import { NextRequest, NextResponse } from "next/server";
import { getUsuarioCondominio, podeGerirChamados, podeVisualizarAdmin } from "@/lib/condominioAuth";
import { conectar, getCondominioAtual, resolverUnidade } from "@/lib/condominioDados";
import { rotuloUnidade, validarNome, validarPrazos } from "@/lib/condominioRegras";

export const dynamic = "force-dynamic";

// Configurações do condomínio.
//
// GET: qualquer usuário logado recebe nome, prazos, categorias ativas e a
// própria unidade (usados na abertura de chamado). Síndico, conselheiro e
// conselheiro-admin recebem também todas as categorias, torres e unidades.
// PUT: o síndico altera nome e prazos.
export async function GET() {
  try {
    const usuario = await getUsuarioCondominio();
    if (!usuario) {
      return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    }
    const sql = conectar();
    const condominio = await getCondominioAtual(sql, usuario.condominioId);
    const admin = podeVisualizarAdmin(usuario.perfil);

    const [categorias, minhaUnidade] = await Promise.all([
      sql`
        SELECT id, nome, ordem, ativo FROM cond_categorias
        WHERE condominio_id = ${condominio.id} AND (${admin}::boolean OR ativo)
        ORDER BY ativo DESC, ordem, nome
      `,
      resolverUnidade(sql, condominio.id, usuario),
    ]);

    if (!admin) {
      return NextResponse.json({ condominio, categorias, minhaUnidade, perfil: usuario.perfil });
    }

    const [torres, unidades] = (await Promise.all([
      sql`
        SELECT t.id, t.nome, t.ordem, t.ativo,
               (SELECT count(*)::int FROM cond_unidades u WHERE u.torre_id = t.id AND u.ativo) AS unidades_ativas
        FROM cond_torres t
        WHERE t.condominio_id = ${condominio.id}
        ORDER BY t.ativo DESC, t.ordem, t.nome
      `,
      sql`
        SELECT u.id, u.nome, u.ativo, u.torre_id, t.nome AS torre
        FROM cond_unidades u
        LEFT JOIN cond_torres t ON t.id = u.torre_id
        WHERE u.condominio_id = ${condominio.id}
        ORDER BY t.ordem NULLS FIRST, t.nome NULLS FIRST,
                 length(u.nome), u.nome
      `,
    ])) as Record<string, any>[][];

    const variasTorres = torres.filter((t) => t.ativo).length > 1;
    const unidadesComRotulo = unidades.map((u) => ({
      ...u,
      rotulo: rotuloUnidade(u.torre, u.nome, variasTorres),
    }));

    return NextResponse.json({
      condominio,
      categorias,
      minhaUnidade,
      torres,
      unidades: unidadesComRotulo,
      variasTorres,
      perfil: usuario.perfil,
      podeEditar: podeGerirChamados(usuario.perfil),
    });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Erro ao carregar as configurações do condomínio." }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  try {
    const usuario = await getUsuarioCondominio();
    if (!usuario || !podeGerirChamados(usuario.perfil)) {
      return NextResponse.json({ error: "Só o síndico altera as configurações." }, { status: 403 });
    }
    const body = (await request.json()) ?? {};
    // Sem "nome", a chamada só atualiza o salário mínimo (painel de áreas comuns).
    const dadosGerais = body.nome !== undefined;
    if (dadosGerais) {
      const erroNome = validarNome(body.nome, "Nome do condomínio", 80);
      if (erroNome) return NextResponse.json({ error: erroNome }, { status: 400 });
      const erroPrazo = validarPrazos(body);
      if (erroPrazo) return NextResponse.json({ error: erroPrazo }, { status: 400 });
    }
    const salario = body.salarioMinimo === undefined ? null : Number(body.salarioMinimo);
    if (salario !== null && (!Number.isFinite(salario) || salario <= 0 || salario > 100000)) {
      return NextResponse.json({ error: "Salário mínimo: informe um valor em reais maior que zero." }, { status: 400 });
    }

    const sql = conectar();
    const condominio = await getCondominioAtual(sql, usuario.condominioId);
    // Prazos novos valem para chamados abertos daqui em diante; os já
    // abertos mantêm o prazo que tinham.
    if (dadosGerais) await sql`
      UPDATE cond_condominios SET
        nome = ${String(body.nome).trim()},
        prazo_urgente_horas = ${Number(body.prazoUrgenteHoras)},
        prazo_normal_dias = ${Number(body.prazoNormalDias)},
        atualizado_em = now(),
        atualizado_por = ${usuario.email}
      WHERE id = ${condominio.id}
    `;
    // Base da taxa das reservas: novas reservas usam o valor novo.
    if (salario !== null) {
      await sql`UPDATE cond_condominios SET salario_minimo = ${Math.round(salario * 100) / 100} WHERE id = ${condominio.id}`;
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Erro ao salvar as configurações." }, { status: 500 });
  }
}
