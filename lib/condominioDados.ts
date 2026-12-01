import { neon } from "@neondatabase/serverless";
import { rotuloUnidade, type ConfigPrazos } from "@/lib/condominioRegras";

// Leituras comuns do módulo de Condomínio: o condomínio atual, suas
// configurações e a estrutura de torres/unidades.
//
// Por enquanto o sistema atende um condomínio por vez (o primeiro cadastrado
// em cond_condominios). As tabelas já guardam condominio_id para, numa etapa
// seguinte, cada usuário ficar ligado ao seu condomínio.

export type Sql = ReturnType<typeof conectar>;

export function conectar() {
  return neon(process.env.DATABASE_URL!, { fetchOptions: { cache: "no-store" } });
}

export type Condominio = ConfigPrazos & { id: number; nome: string };

export async function getCondominioAtual(sql: Sql): Promise<Condominio> {
  const rows = (await sql`
    SELECT id, nome, prazo_urgente_horas, prazo_normal_dias
    FROM cond_condominios ORDER BY id LIMIT 1
  `) as Record<string, any>[];
  if (rows.length === 0) {
    throw new Error("Nenhum condomínio cadastrado. Rode a migração 0042_condominio_simplificado.sql.");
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

// Unidade do usuário logado: pelo id gravado no Clerk ou, para cadastros
// antigos que só têm o texto ("Bloco 2, Apto 304"), pelo rótulo.
export async function resolverUnidade(
  sql: Sql,
  condominioId: number,
  usuario: { unidadeId: number | null; unidade: string | null }
): Promise<UnidadeResolvida | null> {
  const variasTorres = await temVariasTorres(sql, condominioId);
  const rows = (await sql`
    SELECT u.id, u.nome, t.nome AS torre
    FROM cond_unidades u
    LEFT JOIN cond_torres t ON t.id = u.torre_id
    WHERE u.condominio_id = ${condominioId} AND u.ativo
      AND (
        u.id = ${usuario.unidadeId}::int
        OR (${usuario.unidadeId}::int IS NULL AND ${usuario.unidade}::text IS NOT NULL AND (
          lower(u.nome) = lower(${usuario.unidade}::text)
          OR lower(t.nome || ', ' || u.nome) = lower(${usuario.unidade}::text)
        ))
      )
    LIMIT 2
  `) as Record<string, any>[];
  // Pelo rótulo, só vale se apontar para uma única unidade ("Apto 101" num
  // condomínio com várias torres é ambíguo).
  if (rows.length !== 1) return null;
  const r = rows[0];
  return { id: Number(r.id), rotulo: rotuloUnidade(r.torre, r.nome, variasTorres) };
}

// Unidade ativa do condomínio, pelo id — usada ao vincular um morador.
export async function buscarUnidade(sql: Sql, condominioId: number, unidadeId: number): Promise<UnidadeResolvida | null> {
  return resolverUnidade(sql, condominioId, { unidadeId, unidade: null });
}

// Valor de unidade vindo de um formulário: null limpa o vínculo; um id
// precisa ser de unidade ativa. Devolve o que gravar no Clerk.
export async function metadataDaUnidade(
  unidadeId: unknown
): Promise<{ ok: true; metadata: { unidadeCondominioId: number | null; unidadeCondominio: string | null } } | { ok: false; erro: string }> {
  if (unidadeId === undefined || unidadeId === null || unidadeId === "") {
    return { ok: true, metadata: { unidadeCondominioId: null, unidadeCondominio: null } };
  }
  const id = Number(unidadeId);
  if (!Number.isInteger(id) || id <= 0) return { ok: false, erro: "Unidade inválida." };
  const sql = conectar();
  const condominio = await getCondominioAtual(sql);
  const unidade = await buscarUnidade(sql, condominio.id, id);
  if (!unidade) return { ok: false, erro: "Unidade não encontrada ou desativada. Confira em Configurações." };
  return { ok: true, metadata: { unidadeCondominioId: unidade.id, unidadeCondominio: unidade.rotulo } };
}
