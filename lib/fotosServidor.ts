import { obterIndicadores } from "@/lib/indicadoresRiscos";
import { contagemPorNivel, type FotoIndicadores } from "@/lib/fotosIndicadores";
import { ESCOPO_TODOS, type Escopo } from "@/lib/escopoRiscos";
import { idsDoEscopo } from "@/lib/escopoServidor";

// B22 · Grava as fotos do mês `referencia` (AAAA-MM-01): uma consolidada
// (projeto_id e unidade_id NULL), uma por projeto e (B36) uma por unidade
// organizacional que tenha riscos nela ou abaixo dela, somando a árvore.
// Regrava se já existir (upsert), então a última gravação do mês é a que fica.

async function montarFoto(sql: any, escopo: Escopo): Promise<FotoIndicadores> {
  const ind = await obterIndicadores(sql, escopo);
  const ids = await idsDoEscopo(sql, escopo);
  const projetados = await sql`
    SELECT nivel_projetado AS nivel, COUNT(*)::int AS total
    FROM riscos
    WHERE nivel_projetado IS NOT NULL AND (${ids}::int[] IS NULL OR id = ANY(${ids}::int[]))
    GROUP BY nivel_projetado
  `;
  const k = ind.kpis;
  return {
    total: k.total,
    ativos: k.ativos,
    mitigados: k.mitigados,
    ativosPorNivel: contagemPorNivel(ind.niveis),
    inerente: contagemPorNivel(ind.niveisIniciais),
    atual: contagemPorNivel(ind.niveisAtuaisTodos),
    projetado: contagemPorNivel(projetados),
    semTratamento: k.semTratamento,
    altoCriticoTotal: k.altoCriticoTotal,
    altoCriticoComTratamento: k.altoCriticoComTratamento,
    acoesAtrasadas: k.acoesAtrasadas,
    revisoesVencidas: k.revisoesVencidas,
    auditoriaPendentes: k.auditoriaPendentes,
    planosAbertos: k.planosAbertos,
  };
}

export async function capturarFotos(sql: any, referencia: string, origem: "rotina" | "manual"): Promise<number> {
  const projetos = await sql`SELECT id FROM projetos ORDER BY id`;
  // Unidades com risco nelas ou em alguma unidade abaixo (as demais teriam foto zerada).
  const unidades = await sql`
    WITH RECURSIVE acima AS (
      SELECT DISTINCT unidade_id AS id FROM riscos WHERE unidade_id IS NOT NULL
      UNION
      SELECT u.pai_id FROM unidades_organizacionais u JOIN acima a ON u.id = a.id WHERE u.pai_id IS NOT NULL
    )
    SELECT id FROM acima ORDER BY id`;
  const alvos: { projetoId: number | null; unidadeId: number | null }[] = [
    { projetoId: null, unidadeId: null },
    ...projetos.map((p: any) => ({ projetoId: p.id, unidadeId: null })),
    ...unidades.map((u: any) => ({ projetoId: null, unidadeId: u.id })),
  ];
  // Em lotes de 4, para caber no tempo da rotina.
  for (let i = 0; i < alvos.length; i += 4) {
    await Promise.all(
      alvos.slice(i, i + 4).map(async ({ projetoId, unidadeId }) => {
        const dados = await montarFoto(sql, { ...ESCOPO_TODOS, projetoId, unidade: unidadeId });
        await sql`
          INSERT INTO fotos_indicadores (referencia, projeto_id, unidade_id, dados, origem)
          VALUES (${referencia}, ${projetoId}, ${unidadeId}, ${JSON.stringify(dados)}::jsonb, ${origem})
          ON CONFLICT (referencia, COALESCE(projeto_id, 0), COALESCE(unidade_id, 0))
          DO UPDATE SET dados = EXCLUDED.dados, capturado_em = now(), origem = EXCLUDED.origem
        `;
      })
    );
  }
  return alvos.length;
}
