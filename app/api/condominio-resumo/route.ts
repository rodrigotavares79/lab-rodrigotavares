import { NextRequest, NextResponse } from "next/server";
import { getUsuarioCondominio, podeVisualizarAdmin } from "@/lib/condominioAuth";
import { conectar, getCondominioAtual, temVariasTorres } from "@/lib/condominioDados";
import { hojeBrasilia } from "@/lib/condominioReservas";
import { ehMesValido, limitesDoMes } from "@/lib/condominioResumo";

export const dynamic = "force-dynamic";

// GET /api/condominio-resumo?mes=AAAA-MM — Resumo do mês para a
// administração: chamados (abertos, concluídos, cancelados, tempo e prazo),
// por categoria e por local, e reservas com a cobrança por unidade.
export async function GET(request: NextRequest) {
  try {
    const usuario = await getUsuarioCondominio();
    if (!usuario || !podeVisualizarAdmin(usuario.perfil)) {
      return NextResponse.json({ error: "Acesso restrito à administração." }, { status: 403 });
    }
    const hoje = hojeBrasilia();
    const mesParam = request.nextUrl.searchParams.get("mes");
    const mes = ehMesValido(mesParam) ? mesParam : hoje.slice(0, 7);
    const { inicio, fim } = limitesDoMes(mes);
    const mesInicio = `${mes}-01`;

    const sql = conectar();
    const condominio = await getCondominioAtual(sql, usuario.condominioId);
    const cid = condominio.id;

    // Data de conclusão/cancelamento = última movimentação para o status.
    const [kpis, porCategoria, porLocal, chamadosDoMes, reservasPorArea, cobranca, variasTorres] = await Promise.all([
      sql`
        WITH encerr AS (
          SELECT h.chamado_id, h.status_novo, max(h.criado_em) AS em
          FROM chamados_historico h JOIN chamados c ON c.id = h.chamado_id
          WHERE c.condominio_id = ${cid} AND h.status_novo IN ('Concluído', 'Cancelado')
          GROUP BY h.chamado_id, h.status_novo
        ),
        concluidos_mes AS (
          SELECT c.id, c.criado_em, c.prazo_sla, e.em
          FROM encerr e JOIN chamados c ON c.id = e.chamado_id
          WHERE e.status_novo = 'Concluído' AND c.status = 'Concluído'
            AND e.em >= ${inicio}::timestamptz AND e.em < ${fim}::timestamptz
        )
        SELECT
          (SELECT count(*)::int FROM chamados WHERE condominio_id = ${cid} AND criado_em >= ${inicio}::timestamptz AND criado_em < ${fim}::timestamptz) AS abertos,
          (SELECT count(*)::int FROM chamados WHERE condominio_id = ${cid} AND urgencia = 'Urgente' AND criado_em >= ${inicio}::timestamptz AND criado_em < ${fim}::timestamptz) AS urgentes,
          (SELECT count(*)::int FROM concluidos_mes) AS concluidos,
          (SELECT count(*)::int FROM encerr e JOIN chamados c ON c.id = e.chamado_id
             WHERE e.status_novo = 'Cancelado' AND c.status = 'Cancelado' AND e.em >= ${inicio}::timestamptz AND e.em < ${fim}::timestamptz) AS cancelados,
          (SELECT count(*)::int FROM concluidos_mes WHERE prazo_sla IS NULL OR em <= prazo_sla) AS concluidos_no_prazo,
          (SELECT avg(extract(epoch FROM em - criado_em)) / 86400 FROM concluidos_mes)::float AS tempo_medio_dias,
          (SELECT count(*)::int FROM chamados WHERE condominio_id = ${cid} AND status IN ('Aberto', 'Em andamento')) AS em_aberto_agora,
          (SELECT count(*)::int FROM chamados WHERE condominio_id = ${cid} AND status IN ('Aberto', 'Em andamento') AND prazo_sla < now()) AS atrasados_agora
      `,
      sql`
        SELECT cat.nome AS categoria,
          count(*) FILTER (WHERE c.criado_em >= ${inicio}::timestamptz AND c.criado_em < ${fim}::timestamptz)::int AS abertos,
          count(*) FILTER (WHERE c.status = 'Concluído' AND c.atualizado_em >= ${inicio}::timestamptz AND c.atualizado_em < ${fim}::timestamptz)::int AS concluidos,
          count(*) FILTER (WHERE c.status IN ('Aberto', 'Em andamento'))::int AS em_aberto
        FROM chamados c JOIN cond_categorias cat ON cat.id = c.categoria_id
        WHERE c.condominio_id = ${cid}
        GROUP BY cat.nome
        HAVING count(*) FILTER (WHERE c.criado_em >= ${inicio}::timestamptz AND c.criado_em < ${fim}::timestamptz) > 0
            OR count(*) FILTER (WHERE c.status IN ('Aberto', 'Em andamento')) > 0
            OR count(*) FILTER (WHERE c.status = 'Concluído' AND c.atualizado_em >= ${inicio}::timestamptz AND c.atualizado_em < ${fim}::timestamptz) > 0
        ORDER BY abertos DESC, em_aberto DESC, cat.nome
      `,
      sql`
        SELECT CASE WHEN c.area_comum THEN 'Área comum' ELSE COALESCE(t.nome, 'Unidades') END AS local,
               count(*)::int AS abertos
        FROM chamados c
        LEFT JOIN cond_unidades u ON u.id = c.unidade_id
        LEFT JOIN cond_torres t ON t.id = u.torre_id
        WHERE c.condominio_id = ${cid} AND c.criado_em >= ${inicio}::timestamptz AND c.criado_em < ${fim}::timestamptz
        GROUP BY 1 ORDER BY abertos DESC, 1
      `,
      sql`
        SELECT c.id, c.titulo, cat.nome AS categoria, c.urgencia, c.status,
               CASE WHEN c.area_comum THEN 'Área comum' ELSE COALESCE(c.aberto_por_unidade, '—') END AS local,
               c.aberto_por_nome, c.criado_em, c.prazo_sla,
               (SELECT max(h.criado_em) FROM chamados_historico h WHERE h.chamado_id = c.id AND h.status_novo = c.status AND c.status IN ('Concluído', 'Cancelado')) AS encerrado_em
        FROM chamados c LEFT JOIN cond_categorias cat ON cat.id = c.categoria_id
        WHERE c.condominio_id = ${cid} AND c.criado_em >= ${inicio}::timestamptz AND c.criado_em < ${fim}::timestamptz
        ORDER BY c.criado_em
      `,
      (sql`
        SELECT a.nome AS area,
          count(*) FILTER (WHERE r.status = 'Confirmada')::int AS confirmadas,
          count(*) FILTER (WHERE r.status = 'Cancelada')::int AS canceladas,
          COALESCE(sum(r.valor_taxa) FILTER (WHERE r.taxa_situacao = 'A cobrar'), 0)::float AS a_cobrar
        FROM cond_reservas r JOIN cond_areas a ON a.id = r.area_id
        WHERE r.condominio_id = ${cid} AND r.data >= ${mesInicio}::date AND r.data < (${mesInicio}::date + interval '1 month')
        GROUP BY a.nome ORDER BY a.nome
      ` as Promise<Record<string, any>[]>).catch(() => [] as Record<string, any>[]),
      (sql`
        SELECT r.unidade_rotulo AS unidade, count(*)::int AS reservas,
               string_agg(a.nome || ' ' || to_char(r.data, 'DD/MM') || CASE WHEN r.status = 'Cancelada' THEN ' (cancelada)' ELSE '' END, '; ' ORDER BY r.data) AS detalhe,
               sum(r.valor_taxa)::float AS valor
        FROM cond_reservas r JOIN cond_areas a ON a.id = r.area_id
        WHERE r.condominio_id = ${cid} AND r.taxa_situacao = 'A cobrar' AND r.valor_taxa > 0
          AND r.data >= ${mesInicio}::date AND r.data < (${mesInicio}::date + interval '1 month')
        GROUP BY r.unidade_rotulo ORDER BY r.unidade_rotulo
      ` as Promise<Record<string, any>[]>).catch(() => [] as Record<string, any>[]),
      temVariasTorres(sql, cid),
    ]);

    return NextResponse.json({
      mes,
      mesAtual: hoje.slice(0, 7),
      condominio: condominio.nome,
      kpis: (kpis as Record<string, any>[])[0],
      porCategoria,
      porLocal: variasTorres ? porLocal : (porLocal as Record<string, any>[]).map((l) => ({ ...l, local: l.local === "Área comum" ? l.local : "Unidades" })),
      chamadosDoMes,
      reservasPorArea,
      cobranca,
    });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Erro ao montar o resumo do mês." }, { status: 500 });
  }
}
