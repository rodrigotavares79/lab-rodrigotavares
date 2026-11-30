// B36 · Escopo dos relatórios e do dashboard: projeto, unidade organizacional
// (somando as unidades abaixo dela) e localidade. Módulo puro, testado em
// tests/escopoRiscos.test.mts; a conversão para a lista de riscos fica em
// lib/escopoServidor.ts.

export type Escopo = {
  projetoId: number | null;
  /** id da unidade (vale ela e as de baixo), "sem" = riscos sem unidade, null = todas. */
  unidade: number | "sem" | null;
  /** id da localidade, "corp" = corporativo (sem localidade), null = todas. */
  localidade: number | "corp" | null;
};

export const ESCOPO_TODOS: Escopo = { projetoId: null, unidade: null, localidade: null };

const id = (v: string | null) => (v && /^\d+$/.test(v) && Number(v) > 0 ? Number(v) : null);

/** Lê ?projetoId=&unidade=&localidade= da URL. */
export function lerEscopo(p: { get(nome: string): string | null }): { escopo: Escopo } | { erro: string } {
  const pj = p.get("projetoId");
  const un = p.get("unidade");
  const lo = p.get("localidade");
  if (pj && id(pj) === null) return { erro: "projetoId deve ser numérico." };
  if (un && un !== "sem" && id(un) === null) return { erro: "unidade deve ser numérica ou \"sem\"." };
  if (lo && lo !== "corp" && id(lo) === null) return { erro: "localidade deve ser numérica ou \"corp\"." };
  return {
    escopo: {
      projetoId: id(pj),
      unidade: un === "sem" ? "sem" : id(un),
      localidade: lo === "corp" ? "corp" : id(lo),
    },
  };
}

export function escopoVazio(e: Escopo): boolean {
  return e.projetoId === null && e.unidade === null && e.localidade === null;
}

/** As fotos mensais (B22) existem para o portfólio, por projeto e por unidade (sem combinar filtros). */
export function escopoTemFotos(e: Escopo): boolean {
  if (e.localidade !== null || e.unidade === "sem") return false;
  return !(e.projetoId !== null && e.unidade !== null);
}

/** Chave da foto mensal do escopo (só quando escopoTemFotos). */
export function chaveFoto(e: Escopo): { projetoId: number; unidadeId: number } {
  return { projetoId: e.projetoId ?? 0, unidadeId: typeof e.unidade === "number" ? e.unidade : 0 };
}

/** Monta a query string do escopo (para links e para as chamadas das telas). */
export function queryEscopo(e: Escopo): string {
  const q = new URLSearchParams();
  if (e.projetoId !== null) q.set("projetoId", String(e.projetoId));
  if (e.unidade !== null) q.set("unidade", String(e.unidade));
  if (e.localidade !== null) q.set("localidade", String(e.localidade));
  const s = q.toString();
  return s ? `?${s}` : "";
}

/** Descrição do escopo para o título dos relatórios. */
export function descreverEscopo(e: Escopo, nomes: { projeto?: string | null; unidade?: string | null; localidade?: string | null }): string {
  if (escopoVazio(e)) return "Todo o portfólio (consolidado)";
  const partes: string[] = [];
  if (e.unidade === "sem") partes.push("Riscos sem unidade definida");
  else if (e.unidade !== null) partes.push(`${nomes.unidade ?? "Unidade"} (e unidades abaixo)`);
  if (e.localidade === "corp") partes.push("Corporativo");
  else if (e.localidade !== null) partes.push(nomes.localidade ?? "Localidade");
  if (e.projetoId !== null) partes.push(`Projeto ${nomes.projeto ?? ""}`.trim());
  return partes.join(" · ");
}

/**
 * Agrupa por unidade para o consolidado: cada risco conta na unidade que fica
 * logo abaixo da raiz (raiz = unidade filtrada ou, sem filtro, a Presidência
 * quando há uma só no topo). Risco na própria raiz conta nela; sem unidade, em null.
 */
export function unidadeDoConsolidado(
  unidadeId: number | null,
  unidades: { id: number; pai_id: number | null; nivel?: string }[],
  raiz: number | null
): number | null {
  if (unidadeId === null || unidadeId === undefined) return null;
  const porId = new Map(unidades.map((u) => [u.id, u]));
  let atual = porId.get(unidadeId);
  if (!atual) return null;
  if (atual.id === raiz) return raiz;
  for (let i = 0; i < 20 && atual; i++) {
    if ((atual.pai_id ?? null) === raiz) return atual.id;
    atual = atual.pai_id != null ? porId.get(atual.pai_id) : undefined;
  }
  return null; // fora da raiz (não deveria acontecer quando o escopo é a raiz)
}

/** Raiz padrão do consolidado: a Presidência, se for a única unidade no topo. */
export function raizPadrao(unidades: { id: number; pai_id: number | null; nivel?: string }[]): number | null {
  const topo = unidades.filter((u) => u.pai_id === null);
  return topo.length === 1 && topo[0].nivel === "Presidência" ? topo[0].id : null;
}
