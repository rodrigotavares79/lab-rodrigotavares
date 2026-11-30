// B36 · Converte o escopo (projeto, unidade com as de baixo, localidade) na
// lista de ids de riscos usada nas consultas dos relatórios: null = sem
// filtro (todos os riscos); lista vazia = nenhum risco no escopo.

import { escopoVazio, type Escopo } from "@/lib/escopoRiscos";

type Sql = (strings: TemplateStringsArray, ...valores: any[]) => Promise<any[]>;

export async function idsDoEscopo(sql: Sql, e: Escopo): Promise<number[] | null> {
  if (escopoVazio(e)) return null;
  const modoU = e.unidade === null ? "todas" : e.unidade === "sem" ? "sem" : "id";
  const uid = typeof e.unidade === "number" ? e.unidade : null;
  const modoL = e.localidade === null ? "todas" : e.localidade === "corp" ? "corp" : "id";
  const lid = typeof e.localidade === "number" ? e.localidade : null;
  const linhas = await sql`
    WITH RECURSIVE arvore AS (
      SELECT id FROM unidades_organizacionais WHERE id = ${uid}::int
      UNION ALL
      SELECT u.id FROM unidades_organizacionais u JOIN arvore a ON u.pai_id = a.id
    )
    SELECT r.id FROM riscos r
    WHERE (${e.projetoId}::int IS NULL OR r.projeto_id = ${e.projetoId}::int)
      AND (${modoU} = 'todas'
           OR (${modoU} = 'sem' AND r.unidade_id IS NULL)
           OR (${modoU} = 'id' AND r.unidade_id IN (SELECT id FROM arvore)))
      AND (${modoL} = 'todas'
           OR (${modoL} = 'corp' AND r.localidade_id IS NULL)
           OR (${modoL} = 'id' AND r.localidade_id = ${lid}::int))`;
  return linhas.map((l: any) => Number(l.id));
}

/** Nomes do projeto, da unidade e da localidade do escopo (para os títulos). */
export async function nomesDoEscopo(sql: Sql, e: Escopo): Promise<{ projeto: string | null; unidade: string | null; localidade: string | null } | null> {
  const [l] = await sql`
    SELECT
      (SELECT nome FROM projetos WHERE id = ${e.projetoId}::int) AS projeto,
      (SELECT nome FROM unidades_organizacionais WHERE id = ${typeof e.unidade === "number" ? e.unidade : null}::int) AS unidade,
      (SELECT nome FROM localidades WHERE id = ${typeof e.localidade === "number" ? e.localidade : null}::int) AS localidade`;
  if ((e.projetoId !== null && !l.projeto) || (typeof e.unidade === "number" && !l.unidade) || (typeof e.localidade === "number" && !l.localidade)) return null;
  return l;
}
