// B30 · Gravação de unidades e localidades (lado do servidor), usada pelo
// cadastro direto e pela aprovação de solicitações de inclusão.

import { chaveNome, normalizarNome, validarLocalidade, validarUnidade, type Unidade } from "@/lib/estruturaRegras";

type Sql = (strings: TemplateStringsArray, ...valores: any[]) => Promise<any[]>;

const textoOuNulo = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);

export async function listarUnidades(sql: Sql): Promise<Unidade[]> {
  return (await sql`SELECT id, nome, sigla, nivel, pai_id, ativo FROM unidades_organizacionais`) as Unidade[];
}

export async function criarUnidade(sql: Sql, d: any, email: string): Promise<{ erro: string } | { id: number; nome: string }> {
  const unidades = await listarUnidades(sql);
  const paiId = d.paiId === null || d.paiId === undefined || d.paiId === "" ? null : Number(d.paiId);
  const erro = validarUnidade({ nome: d.nome, nivel: d.nivel, paiId }, unidades);
  if (erro) return { erro };
  const [u] = await sql`
    INSERT INTO unidades_organizacionais (nome, sigla, nivel, pai_id, responsavel_nome, responsavel_email, criado_por_email)
    VALUES (${normalizarNome(d.nome)}, ${textoOuNulo(d.sigla, 20)}, ${d.nivel}, ${paiId},
            ${textoOuNulo(d.responsavelNome, 120)}, ${textoOuNulo(d.responsavelEmail, 200)}, ${email})
    RETURNING id, nome
  `;
  return u as { id: number; nome: string };
}

export async function criarLocalidade(sql: Sql, d: any, email: string): Promise<{ erro: string } | { id: number; nome: string }> {
  const erro = validarLocalidade(d);
  if (erro) return { erro };
  const nome = normalizarNome(d.nome);
  const existentes = (await sql`SELECT id, nome FROM localidades`) as { id: number; nome: string }[];
  const igual = existentes.find((l) => chaveNome(l.nome) === chaveNome(nome));
  if (igual) return { erro: `Já existe a localidade "${igual.nome}".` };
  const [l] = await sql`
    INSERT INTO localidades (nome, tipo, cidade, uf, criado_por_email)
    VALUES (${nome}, ${d.tipo}, ${textoOuNulo(d.cidade, 80)}, ${d.uf ? String(d.uf).toUpperCase() : null}, ${email})
    RETURNING id, nome
  `;
  return l as { id: number; nome: string };
}
