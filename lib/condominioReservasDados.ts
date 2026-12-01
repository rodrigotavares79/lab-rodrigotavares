import type { Sql } from "@/lib/condominioDados";
import { calcularTaxa, type ConfigArea } from "@/lib/condominioReservas";

// Leituras de banco das reservas de áreas comuns.

export type Area = ConfigArea & {
  id: number;
  nome: string;
  regulamento: string | null;
  ativo: boolean;
  valorTaxa: number;
};

export function mapearArea(r: Record<string, any>, salarioMinimo: number): Area {
  const taxaPercentual = Number(r.taxa_percentual);
  return {
    id: Number(r.id),
    nome: String(r.nome),
    regulamento: r.regulamento ?? null,
    ativo: Boolean(r.ativo),
    permitePeriodos: Boolean(r.permite_periodos),
    permitePreparo: Boolean(r.permite_preparo),
    antecedenciaMinDias: Number(r.antecedencia_min_dias),
    antecedenciaMaxDias: Number(r.antecedencia_max_dias),
    limiteMesUnidade: Number(r.limite_mes_unidade),
    taxaPercentual,
    cancelamentoDias: Number(r.cancelamento_dias),
    valorTaxa: calcularTaxa(salarioMinimo, taxaPercentual),
  };
}

export async function getSalarioMinimo(sql: Sql, condominioId: number): Promise<number> {
  const rows = (await sql`SELECT salario_minimo FROM cond_condominios WHERE id = ${condominioId}`) as Record<string, any>[];
  return Number(rows[0]?.salario_minimo ?? 0);
}

export async function listarAreas(sql: Sql, condominioId: number, incluirInativas: boolean): Promise<Area[]> {
  const salario = await getSalarioMinimo(sql, condominioId);
  const rows = (await sql`
    SELECT * FROM cond_areas
    WHERE condominio_id = ${condominioId} AND (${incluirInativas}::boolean OR ativo)
    ORDER BY ativo DESC, ordem, nome
  `) as Record<string, any>[];
  return rows.map((r) => mapearArea(r, salario));
}

// Chave da trava (pg_advisory_xact_lock) que serializa reservas de uma
// mesma área: duas pessoas reservando o mesmo dia ao mesmo tempo não
// passam as duas.
export const CHAVE_TRAVA_RESERVAS = 70431;
