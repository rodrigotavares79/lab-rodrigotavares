import { NextRequest, NextResponse } from "next/server";
import { getUsuarioCondominio, podeGerirChamados, podeVisualizarAdmin } from "@/lib/condominioAuth";
import { enviarAvisoMudancaStatusChamado } from "@/lib/condominioEmail";
import { emVisaoRestrita, mascararAutorDoChamado } from "@/lib/condominioPrivacidade";
import {
  STATUS_CHAMADO,
  calcularPrazo,
  ehReabertura,
  ehStatusValido,
  ehUrgenciaValida,
  exigeJustificativa,
  moradorPodeMover,
} from "@/lib/condominioRegras";
import { conectar, getCondominioAtual } from "@/lib/condominioDados";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  try {
    const usuario = await getUsuarioCondominio();
    if (!usuario) {
      return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    }

    const { id } = params;
    if (!id || !/^\d+$/.test(id)) {
      return NextResponse.json({ error: "ID de chamado inválido." }, { status: 400 });
    }

    const sql = conectar();
    const condominio = await getCondominioAtual(sql, usuario.condominioId);
    const rows = (await sql`
      SELECT c.id, c.titulo, c.descricao, c.urgencia, c.status, c.prazo_sla, c.global, c.area_comum,
             c.justificativa_ultima_movimentacao, c.aberto_por_email, c.aberto_por_nome,
             c.aberto_por_unidade, c.criado_em, c.atualizado_em,
             c.categoria_id, cat.nome AS categoria,
             c.fornecedor_id, f.nome_fantasia AS fornecedor
      FROM chamados c
      LEFT JOIN cond_categorias cat ON cat.id = c.categoria_id
      LEFT JOIN fornecedores f ON f.id = c.fornecedor_id
      WHERE c.id = ${id} AND c.condominio_id = ${condominio.id}
    `) as Record<string, any>[];

    if (rows.length === 0) {
      return NextResponse.json({ error: "Chamado não encontrado." }, { status: 404 });
    }
    const chamado = rows[0];

    const podeVer = podeVisualizarAdmin(usuario.perfil) || chamado.global || chamado.aberto_por_email === usuario.email;
    if (!podeVer) {
      return NextResponse.json({ error: "Você não tem acesso a este chamado." }, { status: 403 });
    }

    // Chamado global visto por outro condômino: sem nome, unidade ou e-mail
    // de quem abriu.
    const chamadoVisivel = emVisaoRestrita(usuario, chamado) ? mascararAutorDoChamado(chamado) : chamado;

    const eAutor = chamado.aberto_por_email === usuario.email;

    return NextResponse.json({ chamado: chamadoVisivel, perfil: usuario.perfil, eAutor });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Erro ao buscar o chamado." }, { status: 500 });
  }
}

// Síndico/Conselheiro alteram status, urgência, categoria, fornecedor e
// visibilidade. Quem abriu o chamado só conclui, cancela ou reabre (ver
// acoesDoMorador em lib/condominioRegras.ts). Justificativa é obrigatória
// para cancelar e para reabrir.
export async function PATCH(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  try {
    const usuario = await getUsuarioCondominio();
    if (!usuario) {
      return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    }
    const gestor = podeGerirChamados(usuario.perfil);

    const { id } = params;
    if (!id || !/^\d+$/.test(id)) {
      return NextResponse.json({ error: "ID de chamado inválido." }, { status: 400 });
    }

    const body = (await request.json()) ?? {};
    const { status, fornecedorId, global: isGlobal, justificativa, urgencia, categoriaId } = body;

    if (status !== undefined && !ehStatusValido(status)) {
      return NextResponse.json({ error: `Status inválido. Use um de: ${STATUS_CHAMADO.join(", ")}.` }, { status: 400 });
    }
    if (urgencia !== undefined && !ehUrgenciaValida(urgencia)) {
      return NextResponse.json({ error: "Urgência inválida. Use Urgente ou Normal." }, { status: 400 });
    }
    if (categoriaId !== undefined && !Number.isInteger(Number(categoriaId))) {
      return NextResponse.json({ error: "Categoria inválida." }, { status: 400 });
    }

    const sqlLeitura = conectar();
    const condominio = await getCondominioAtual(sqlLeitura, usuario.condominioId);
    const previaRows = (await sqlLeitura`
      SELECT status, aberto_por_email, urgencia, categoria_id
      FROM chamados
      WHERE id = ${id} AND condominio_id = ${condominio.id}
    `) as Record<string, any>[];
    if (previaRows.length === 0) {
      return NextResponse.json({ error: "Chamado não encontrado." }, { status: 404 });
    }
    const previa = previaRows[0];

    const mudandoStatus = status !== undefined && status !== previa.status;
    if (mudandoStatus && exigeJustificativa(previa.status, status) && (!justificativa || !String(justificativa).trim())) {
      return NextResponse.json(
        { error: status === "Cancelado" ? "Explique o motivo do cancelamento." : "Explique o motivo da reabertura." },
        { status: 400 }
      );
    }

    // Status de origem aceitos na gravação (trava contra alteração
    // simultânea). Para síndico/conselheiro, qualquer um.
    let origensPermitidas: string[] = [...STATUS_CHAMADO];
    if (!gestor) {
      if (previa.aberto_por_email !== usuario.email) {
        return NextResponse.json({ error: "Só quem abriu o chamado ou o síndico pode alterá-lo." }, { status: 403 });
      }
      if (fornecedorId !== undefined || isGlobal !== undefined || urgencia !== undefined || categoriaId !== undefined) {
        return NextResponse.json({ error: "Você pode apenas concluir, cancelar ou reabrir o seu chamado." }, { status: 403 });
      }
      if (!mudandoStatus) {
        return NextResponse.json({ error: "Informe o novo status." }, { status: 400 });
      }
      if (!moradorPodeMover(previa.status, status)) {
        return NextResponse.json({ error: `Não é possível passar de "${previa.status}" para "${status}".` }, { status: 400 });
      }
      origensPermitidas = [previa.status];
    }

    if (categoriaId !== undefined && Number(categoriaId) !== previa.categoria_id) {
      const catRows = (await sqlLeitura`
        SELECT id FROM cond_categorias WHERE id = ${Number(categoriaId)} AND condominio_id = ${condominio.id} AND ativo
      `) as Record<string, any>[];
      if (catRows.length === 0) {
        return NextResponse.json({ error: "Categoria não encontrada ou desativada." }, { status: 400 });
      }
    }
    const categoriaParam: number | null = categoriaId !== undefined ? Number(categoriaId) : null;
    const urgenciaParam: string | null = urgencia ?? null;

    // Prazo: reabrir recomeça a contar agora; trocar a urgência recalcula a
    // partir da abertura do chamado.
    const reabrindo = mudandoStatus && ehReabertura(previa.status, status);
    const mudandoUrgencia = urgenciaParam !== null && urgenciaParam !== previa.urgencia;
    const urgenciaFinal = urgenciaParam ?? previa.urgencia;
    const recalcularDaAbertura = mudandoUrgencia && !reabrindo;
    const prazoParam: string | null = reabrindo
      ? calcularPrazo(new Date(), urgenciaFinal, condominio).toISOString()
      : null;
    const msPrazoUrgencia = recalcularDaAbertura
      ? calcularPrazo(new Date(0), urgenciaFinal, condominio).getTime()
      : null;

    // fornecedorId: undefined = manter; null/"" = remover; número = trocar.
    const fornecedorDefinido = fornecedorId !== undefined;
    const fornecedorParam =
      fornecedorDefinido && fornecedorId !== null && fornecedorId !== "" ? Number(fornecedorId) : null;
    if (fornecedorParam !== null && !Number.isInteger(fornecedorParam)) {
      return NextResponse.json({ error: "Fornecedor inválido." }, { status: 400 });
    }
    if (fornecedorParam !== null) {
      const fornRows = (await sqlLeitura`SELECT ativo FROM fornecedores WHERE id = ${fornecedorParam} AND condominio_id = ${usuario.condominioId}`) as Record<string, any>[];
      if (fornRows.length === 0) {
        return NextResponse.json({ error: "Fornecedor não encontrado." }, { status: 400 });
      }
      const fornecedorAtualRows = (await sqlLeitura`SELECT fornecedor_id FROM chamados WHERE id = ${id}`) as Record<string, any>[];
      const jaEraOFornecedor = fornecedorAtualRows[0]?.fornecedor_id === fornecedorParam;
      if (fornRows[0].ativo === false && !jaEraOFornecedor) {
        return NextResponse.json({ error: "Este fornecedor está desativado e não pode receber novos chamados." }, { status: 400 });
      }
    }
    const statusParam: string | null = status ?? null;
    const globalParam: boolean | null = isGlobal !== undefined ? Boolean(isGlobal) : null;
    const justificativaParam: string | null =
      justificativa !== undefined && justificativa !== null ? String(justificativa) : null;

    const sql = sqlLeitura;

    // Leitura do estado atual, atualização e linha do histórico numa única
    // instrução SQL (atômica): se qualquer parte falhar, nada é gravado, e o
    // FOR UPDATE impede que duas movimentações simultâneas se atropelem.
    let rows: Record<string, any>[];
    try {
      rows = (await sql`
        WITH atual AS (
          SELECT id, status, fornecedor_id, global, titulo, aberto_por_email, aberto_por_nome
          FROM chamados
          WHERE id = ${id} AND condominio_id = ${condominio.id}
            AND (${gestor}::boolean OR aberto_por_email = ${usuario.email})
            AND status = ANY(${origensPermitidas}::text[])
          FOR UPDATE
        ),
        upd AS (
          UPDATE chamados c
          SET status = COALESCE(${statusParam}::text, a.status),
              fornecedor_id = CASE WHEN ${fornecedorDefinido}::boolean THEN ${fornecedorParam}::int ELSE a.fornecedor_id END,
              global = COALESCE(${globalParam}::boolean, a.global),
              urgencia = COALESCE(${urgenciaParam}::text, c.urgencia),
              categoria_id = COALESCE(${categoriaParam}::int, c.categoria_id),
              prazo_sla = CASE
                WHEN ${prazoParam}::timestamptz IS NOT NULL THEN ${prazoParam}::timestamptz
                WHEN ${msPrazoUrgencia}::bigint IS NOT NULL THEN c.criado_em + make_interval(secs => ${msPrazoUrgencia}::bigint / 1000.0)
                ELSE c.prazo_sla
              END,
              justificativa_ultima_movimentacao = COALESCE(${justificativaParam}::text, c.justificativa_ultima_movimentacao),
              atualizado_em = now()
          FROM atual a
          WHERE c.id = a.id
          RETURNING c.id, c.status, c.fornecedor_id, c.global,
                    a.status AS status_anterior, a.titulo, a.aberto_por_email, a.aberto_por_nome
        ),
        hist AS (
          INSERT INTO chamados_historico (
            chamado_id, status_anterior, status_novo, justificativa, fornecedor_id, global, autor_email, autor_nome
          )
          SELECT id, status_anterior, status, ${justificativaParam}::text, fornecedor_id, global,
                 ${usuario.email}, ${usuario.nome}
          FROM upd
        )
        SELECT * FROM upd
      `) as Record<string, any>[];
    } catch (err) {
      // 23503 = violação de chave estrangeira (fornecedor inexistente).
      if ((err as { code?: string })?.code === "23503") {
        return NextResponse.json({ error: "Fornecedor não encontrado." }, { status: 400 });
      }
      throw err;
    }

    if (rows.length === 0) {
      // O chamado existia na leitura prévia: alguém o alterou no meio tempo.
      return NextResponse.json(
        { error: "O chamado foi alterado por outra pessoa enquanto você editava. Recarregue a página e tente de novo." },
        { status: 409 }
      );
    }
    const resultado = rows[0];
    const atual = {
      status: resultado.status_anterior,
      titulo: resultado.titulo,
      aberto_por_email: resultado.aberto_por_email,
      aberto_por_nome: resultado.aberto_por_nome,
    };
    const novoStatus = resultado.status;
    const novaJustificativa = justificativaParam;

    // Avisa o condômino que abriu o chamado só quando o status realmente
    // muda (e não foi ele mesmo quem mudou) — não a cada edição de fornecedor/visibilidade. Falha de e-mail
    // não deve quebrar a resposta da API.
    if (status !== undefined && status !== atual.status && atual.aberto_por_email !== usuario.email) {
      try {
        await enviarAvisoMudancaStatusChamado(
          atual.aberto_por_email,
          atual.aberto_por_nome || atual.aberto_por_email,
          Number(id),
          atual.titulo,
          novoStatus,
          novaJustificativa
        );
      } catch (err) {
        console.error("Falha ao notificar condômino sobre mudança de status:", err);
      }
    }

    return NextResponse.json({
      chamado: { id: resultado.id, status: resultado.status, fornecedor_id: resultado.fornecedor_id, global: resultado.global },
    });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Erro interno ao atualizar o chamado." }, { status: 500 });
  }
}
