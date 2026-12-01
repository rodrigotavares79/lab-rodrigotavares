import { NextRequest, NextResponse } from "next/server";
import { getUsuarioCondominio, podeGerirChamados, podeVisualizarAdmin } from "@/lib/condominioAuth";
import { buscarUnidade, conectar, getCondominioAtual, resolverUnidade } from "@/lib/condominioDados";
import { enviarConfirmacaoReserva } from "@/lib/condominioEmail";
import {
  ehDataValida,
  ehPeriodo,
  formatarData,
  hojeBrasilia,
  janelaDeReserva,
  somarDias,
  validarAntecedencia,
} from "@/lib/condominioReservas";
import { CHAVE_TRAVA_RESERVAS, listarAreas } from "@/lib/condominioReservasDados";

export const dynamic = "force-dynamic";

// GET /api/condominio-reservas?area=ID&mes=AAAA-MM
// Áreas reserváveis, ocupação do mês (sem identificar moradores, para quem
// não é da administração), as reservas da minha unidade e, para a
// administração, todas as reservas do mês com a taxa a cobrar.
export async function GET(request: NextRequest) {
  try {
    const usuario = await getUsuarioCondominio();
    if (!usuario) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });

    const sql = conectar();
    const condominio = await getCondominioAtual(sql, usuario.condominioId);
    const admin = podeVisualizarAdmin(usuario.perfil);
    const hoje = hojeBrasilia();

    const [areas, minhaUnidade] = await Promise.all([
      listarAreas(sql, condominio.id, false),
      resolverUnidade(sql, condominio.id, usuario),
    ]);

    const areaParam = Number(request.nextUrl.searchParams.get("area"));
    const area = areas.find((a) => a.id === areaParam) ?? areas[0] ?? null;

    const mesParam = request.nextUrl.searchParams.get("mes");
    const mes = mesParam && /^\d{4}-\d{2}$/.test(mesParam)
      ? mesParam
      : (area ? janelaDeReserva(hoje, area).de : hoje).slice(0, 7);
    const inicioMes = `${mes}-01`;
    const proximoMes = somarDias(inicioMes, 32).slice(0, 7) + "-01";

    // Ocupação do mês exibido (com um dia de folga de cada lado, por causa
    // dos dias de preparo).
    const ocupacao = area
      ? ((await sql`
          SELECT to_char(data, 'YYYY-MM-DD') AS data, periodo, preparo,
                 (unidade_id = ${minhaUnidade?.id ?? null}::int) AS minha,
                 CASE WHEN ${admin}::boolean THEN unidade_rotulo END AS unidade
          FROM cond_reservas
          WHERE area_id = ${area.id} AND status = 'Confirmada'
            AND data >= ${inicioMes}::date - 1 AND data <= ${proximoMes}::date + 1
          ORDER BY data
        `) as Record<string, any>[])
      : [];

    const minhasReservas = minhaUnidade
      ? ((await sql`
          SELECT r.id, to_char(r.data, 'YYYY-MM-DD') AS data, r.periodo, r.preparo, r.status,
                 r.valor_taxa::float AS valor_taxa, r.taxa_situacao, r.observacao,
                 a.nome AS area, a.cancelamento_dias, r.reservado_por_nome
          FROM cond_reservas r JOIN cond_areas a ON a.id = r.area_id
          WHERE r.unidade_id = ${minhaUnidade.id}
            AND (r.data >= ${hoje}::date - 30)
          ORDER BY (r.status = 'Cancelada'), r.data
          LIMIT 20
        `) as Record<string, any>[])
      : [];

    let administracao = null;
    if (admin) {
      const [doMes, unidades] = (await Promise.all([
        sql`
          SELECT r.id, to_char(r.data, 'YYYY-MM-DD') AS data, r.periodo, r.preparo, r.status,
                 r.valor_taxa::float AS valor_taxa, r.taxa_situacao, r.unidade_rotulo, r.observacao,
                 r.reservado_por_nome, r.reservado_por_email, r.motivo_cancelamento, a.nome AS area, a.cancelamento_dias
          FROM cond_reservas r JOIN cond_areas a ON a.id = r.area_id
          WHERE r.condominio_id = ${condominio.id}
            AND r.data >= ${inicioMes}::date AND r.data < ${proximoMes}::date
          ORDER BY r.data, r.periodo
        `,
        sql`
          SELECT u.id, u.nome, t.nome AS torre
          FROM cond_unidades u LEFT JOIN cond_torres t ON t.id = u.torre_id
          WHERE u.condominio_id = ${condominio.id} AND u.ativo
          ORDER BY t.ordem NULLS FIRST, t.nome NULLS FIRST, length(u.nome), u.nome
        `,
      ])) as Record<string, any>[][];
      const variasTorres = new Set(unidades.map((u) => u.torre).filter(Boolean)).size > 1;
      const totalACobrar = doMes
        .filter((r) => r.taxa_situacao === "A cobrar")
        .reduce((soma, r) => soma + Number(r.valor_taxa), 0);
      administracao = {
        reservasDoMes: doMes,
        totalACobrar: Math.round(totalACobrar * 100) / 100,
        unidades: unidades.map((u) => ({ id: u.id, rotulo: variasTorres && u.torre ? `${u.torre}, ${u.nome}` : u.nome })),
        podeReservarParaOutros: podeGerirChamados(usuario.perfil),
      };
    }

    return NextResponse.json({ hoje, mes, areas, areaId: area?.id ?? null, ocupacao, minhaUnidade, minhasReservas, administracao });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Erro ao carregar as reservas." }, { status: 500 });
  }
}

// POST /api/condominio-reservas
// { areaId, data, periodo, preparo, observacao, aceiteRegulamento, unidadeId? }
// unidadeId só vale para síndico/conselheiro (reserva em nome de um morador).
export async function POST(request: NextRequest) {
  try {
    const usuario = await getUsuarioCondominio();
    if (!usuario) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });

    const body = (await request.json()) ?? {};
    const { areaId, data, periodo, observacao } = body;
    const preparo = body.preparo === true;

    if (body.aceiteRegulamento !== true) {
      return NextResponse.json({ error: "Para reservar, é preciso ler e aceitar o regulamento da área." }, { status: 400 });
    }
    if (!ehDataValida(data)) return NextResponse.json({ error: "Data inválida." }, { status: 400 });
    if (!ehPeriodo(periodo)) return NextResponse.json({ error: "Período inválido." }, { status: 400 });

    const sql = conectar();
    const condominio = await getCondominioAtual(sql, usuario.condominioId);
    const areas = await listarAreas(sql, condominio.id, false);
    const area = areas.find((a) => a.id === Number(areaId));
    if (!area) return NextResponse.json({ error: "Área não encontrada ou desativada." }, { status: 400 });

    if (!area.permitePeriodos && periodo !== "Dia inteiro") {
      return NextResponse.json({ error: "Esta área só pode ser reservada para o dia inteiro." }, { status: 400 });
    }
    if (preparo && !area.permitePreparo) {
      return NextResponse.json({ error: "Esta área não permite reservar o dia anterior para preparação." }, { status: 400 });
    }
    const erroData = validarAntecedencia(data, hojeBrasilia(), area);
    if (erroData) return NextResponse.json({ error: erroData }, { status: 400 });

    // Unidade: a do próprio morador ou, para a administração, a escolhida.
    const emNomeDeOutro = body.unidadeId !== undefined && body.unidadeId !== null && body.unidadeId !== "";
    if (emNomeDeOutro && !podeGerirChamados(usuario.perfil)) {
      return NextResponse.json({ error: "Só o síndico reserva em nome de outra unidade." }, { status: 403 });
    }
    const unidade = emNomeDeOutro
      ? await buscarUnidade(sql, condominio.id, Number(body.unidadeId))
      : await resolverUnidade(sql, condominio.id, usuario);
    if (!unidade) {
      return NextResponse.json(
        { error: emNomeDeOutro ? "Unidade não encontrada." : "Sua unidade não está vinculada ao seu cadastro. Peça ao síndico para vincular em Condôminos." },
        { status: 400 }
      );
    }

    const obs = typeof observacao === "string" && observacao.trim() ? observacao.trim().slice(0, 500) : null;

    // Trava por área + gravação condicionada numa única transação: só grava
    // se não houver conflito de data/período (incluindo dias de preparo) e
    // se a unidade ainda não atingiu o limite do mês.
    const [, inseridas] = (await sql.transaction([
      sql`SELECT pg_advisory_xact_lock(${CHAVE_TRAVA_RESERVAS}, ${area.id})`,
      sql`
        INSERT INTO cond_reservas (
          condominio_id, area_id, unidade_id, unidade_rotulo, data, periodo, preparo,
          valor_taxa, taxa_situacao, observacao, reservado_por_email, reservado_por_nome, regulamento_aceito_em
        )
        SELECT ${condominio.id}, ${area.id}, ${unidade.id}, ${unidade.rotulo}, ${data}::date, ${periodo}, ${preparo},
               ${area.valorTaxa}, CASE WHEN ${area.valorTaxa}::numeric > 0 THEN 'A cobrar' ELSE 'Dispensada' END,
               ${obs}, ${usuario.email}, ${usuario.nome}, now()
        WHERE NOT EXISTS (
          WITH nova(dia, periodo) AS (
            SELECT ${data}::date, ${periodo}::text
            UNION ALL SELECT ${data}::date - 1, 'Dia inteiro' WHERE ${preparo}::boolean
          ),
          existentes(dia, periodo) AS (
            SELECT data, periodo FROM cond_reservas WHERE area_id = ${area.id} AND status = 'Confirmada'
            UNION ALL
            SELECT data - 1, 'Dia inteiro' FROM cond_reservas WHERE area_id = ${area.id} AND status = 'Confirmada' AND preparo
          )
          SELECT 1 FROM nova n JOIN existentes e ON e.dia = n.dia
          WHERE n.periodo = 'Dia inteiro' OR e.periodo = 'Dia inteiro' OR n.periodo = e.periodo
        )
        AND (
          SELECT count(*) FROM cond_reservas
          WHERE area_id = ${area.id} AND unidade_id = ${unidade.id} AND status = 'Confirmada'
            AND date_trunc('month', data) = date_trunc('month', ${data}::date)
        ) < ${area.limiteMesUnidade}
        RETURNING id
      `,
    ])) as unknown as [unknown, Record<string, any>[]];

    if (inseridas.length === 0) {
      const noMes = (await sql`
        SELECT count(*)::int AS n FROM cond_reservas
        WHERE area_id = ${area.id} AND unidade_id = ${unidade.id} AND status = 'Confirmada'
          AND date_trunc('month', data) = date_trunc('month', ${data}::date)
      `) as { n: number }[];
      if (Number(noMes[0]?.n) >= area.limiteMesUnidade) {
        return NextResponse.json(
          { error: `A unidade ${unidade.rotulo} já tem ${area.limiteMesUnidade} reserva(s) de ${area.nome} neste mês, que é o limite.` },
          { status: 409 }
        );
      }
      return NextResponse.json(
        { error: preparo
            ? "Essa data (ou o dia anterior, para preparação) já está reservada. Escolha outra data ou período."
            : "Essa data e período já estão reservados. Escolha outra data ou período." },
        { status: 409 }
      );
    }

    const id = inseridas[0].id;
    try {
      await enviarConfirmacaoReserva(usuario.email, usuario.nome, {
        area: area.nome,
        data: formatarData(data),
        periodo,
        preparo: preparo ? formatarData(somarDias(data, -1)) : null,
        unidade: unidade.rotulo,
        valorTaxa: area.valorTaxa,
        cancelamentoAte: formatarData(somarDias(data, -area.cancelamentoDias)),
      });
    } catch (err) {
      console.error("Falha ao enviar a confirmação da reserva:", err);
    }

    return NextResponse.json({ ok: true, id });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Erro ao fazer a reserva." }, { status: 500 });
  }
}
