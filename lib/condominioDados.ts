import { neon } from "@neondatabase/serverless";
import { rotuloUnidade, type ConfigPrazos } from "@/lib/condominioRegras";

// Leituras comuns do módulo de Condomínio: o condomínio atual, suas
// configurações e a estrutura de torres/unidades.
//
// Cada usuário trabalha num condomínio por vez (o do seu vínculo ativo, ver
// lib/condominioAuth.ts); todas as consultas recebem esse condominioId.

export type Sql = ReturnType<typeof conectar>;

export function conectar() {
  return neon(process.env.DATABASE_URL!, { fetchOptions: { cache: "no-store" } });
}

export type Condominio = ConfigPrazos & { id: number; nome: string };

export async function getCondominioAtual(sql: Sql, condominioId: number): Promise<Condominio> {
  const rows = (await sql`
    SELECT id, nome, prazo_urgente_horas, prazo_normal_dias
    FROM cond_condominios WHERE id = ${condominioId}
  `) as Record<string, any>[];
  if (rows.length === 0) {
    throw new Error(`Condomínio ${condominioId} não encontrado.`);
  }
  const r = rows[0];
  return {
    id: Number(r.id),
    nome: String(r.nome),
    prazoUrgenteHoras: Number(r.prazo_urgente_horas),
    prazoNormalDias: Number(r.prazo_normal_dias),
  };
}

// Com mais de uma torre ativa, a torre aparece no rótulo das unidades e
// nos filtros; com uma só (ou nenhuma), fica escondida.
export async function temVariasTorres(sql: Sql, condominioId: number): Promise<boolean> {
  const rows = (await sql`
    SELECT count(*)::int AS n FROM cond_torres WHERE condominio_id = ${condominioId} AND ativo
  `) as { n: number }[];
  return Number(rows[0]?.n ?? 0) > 1;
}

export type UnidadeResolvida = { id: number; rotulo: string };

// Unidade ativa do condomínio, pelo id, com o rótulo de exibição.
export async function buscarUnidade(sql: Sql, condominioId: number, unidadeId: number): Promise<UnidadeResolvida | null> {
  const variasTorres = await temVariasTorres(sql, condominioId);
  const rows = (await sql`
    SELECT u.id, u.nome, t.nome AS torre
    FROM cond_unidades u LEFT JOIN cond_torres t ON t.id = u.torre_id
    WHERE u.id = ${unidadeId} AND u.condominio_id = ${condominioId} AND u.ativo
  `) as Record<string, any>[];
  if (rows.length === 0) return null;
  return { id: Number(rows[0].id), rotulo: rotuloUnidade(rows[0].torre, rows[0].nome, variasTorres) };
}

// Unidade do usuário logado (vem do vínculo dele com o condomínio).
export async function resolverUnidade(
  sql: Sql,
  condominioId: number,
  usuario: { unidadeId: number | null }
): Promise<UnidadeResolvida | null> {
  return usuario.unidadeId ? buscarUnidade(sql, condominioId, usuario.unidadeId) : null;
}

// Valor de unidade vindo de um formulário: null/vazio = sem unidade; um id
// precisa ser de unidade ativa do condomínio.
export async function validarUnidadeInformada(
  sql: Sql,
  condominioId: number,
  unidadeId: unknown
): Promise<{ ok: true; unidade: UnidadeResolvida | null } | { ok: false; erro: string }> {
  if (unidadeId === undefined || unidadeId === null || unidadeId === "") return { ok: true, unidade: null };
  const id = Number(unidadeId);
  if (!Number.isInteger(id) || id <= 0) return { ok: false, erro: "Unidade inválida." };
  const unidade = await buscarUnidade(sql, condominioId, id);
  if (!unidade) return { ok: false, erro: "Unidade não encontrada ou desativada. Confira em Configurações." };
  return { ok: true, unidade };
}
