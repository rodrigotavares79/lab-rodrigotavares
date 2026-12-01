import { cache } from "react";
import { cookies } from "next/headers";
import { currentUser } from "@clerk/nextjs/server";
import { neon } from "@neondatabase/serverless";
import { enviarAvisoPrazoConselheiroAdmin } from "@/lib/condominioEmail";
import { rotuloUnidade } from "@/lib/condominioRegras";

// Quem é o usuário dentro do módulo de Gestão de Condomínio (dez/2026).
//
// O login continua no Clerk, mas o vínculo com cada condomínio — perfil,
// unidade, prazo de conselheiro-admin — fica no banco, em cond_membros
// (migração 0045), ligado pelo e-mail principal do Clerk. Um mesmo e-mail
// pode participar de vários condomínios e escolhe em qual está trabalhando;
// a escolha fica no cookie COOKIE_CONDOMINIO e é sempre conferida contra os
// vínculos ativos.
//
// Quem não tem vínculo ativo não entra no condomínio (antes, qualquer
// usuário do Lab entrava como condômino).
//
// Regras de negócio (ver README):
//   - Um síndico e um conselheiro-admin por condomínio (índices no banco).
//   - Só o síndico edita; o conselheiro acompanha e escreve mensagens.
//   - Conselheiro-admin: funções de condômino, mais o poder (temporário,
//     30 dias úteis, renovável) de cadastrar um novo síndico.
export type PerfilCondominio = "sindico" | "conselheiro" | "conselheiro_admin" | "condomino";

export const PERFIS_CONDOMINIO: PerfilCondominio[] = ["sindico", "conselheiro", "conselheiro_admin", "condomino"];

export const COOKIE_CONDOMINIO = "condominio_ativo";

export type UsuarioCondominio = {
  // Id do vínculo (cond_membros.id), em texto.
  id: string;
  clerkUserId: string;
  email: string;
  nome: string;
  perfil: PerfilCondominio;
  condominioId: number;
  condominioNome: string;
  unidade: string | null;
  unidadeId: number | null;
  conselheiroAdminPrazoAte: string | null;
  diasUteisRestantes: number | null;
  conselheiroAdminPrazoValido: boolean;
  adminPlataforma: boolean;
};

export type VinculoResumo = { membroId: number; condominioId: number; condominioNome: string; perfil: PerfilCondominio };

export type ContextoCondominio = {
  clerkUserId: string;
  email: string;
  nome: string;
  adminPlataforma: boolean;
  vinculos: VinculoResumo[];
  usuario: UsuarioCondominio | null;
};

// --- Dias úteis (segunda a sexta, sem calendário de feriados) ---

function ehFimDeSemana(data: Date): boolean {
  const dia = data.getUTCDay();
  return dia === 0 || dia === 6;
}

export function adicionarDiasUteis(base: Date, diasUteis: number): Date {
  const resultado = new Date(base);
  let restantes = diasUteis;
  while (restantes > 0) {
    resultado.setUTCDate(resultado.getUTCDate() + 1);
    if (!ehFimDeSemana(resultado)) restantes -= 1;
  }
  return resultado;
}

export function diasUteisRestantesAte(prazo: Date, agora: Date): number {
  if (prazo <= agora) return 0;
  let dias = 0;
  const cursor = new Date(agora);
  while (cursor < prazo) {
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    if (!ehFimDeSemana(cursor) && cursor <= prazo) dias += 1;
  }
  return dias;
}

export function ehPerfil(v: unknown): v is PerfilCondominio {
  return typeof v === "string" && (PERFIS_CONDOMINIO as string[]).includes(v);
}

// Perfil gravado no Clerk pela versão antiga — usado só na importação.
export function parsePerfilCondominio(metadata: Record<string, unknown>): PerfilCondominio {
  const v = metadata.perfilCondominio;
  return ehPerfil(v) ? v : "condomino";
}

export function calcularPrazoConselheiroAdmin(prazoISO: string | null, agora: Date) {
  if (!prazoISO) return { prazoISO: null as string | null, diasUteisRestantes: null as number | null, prazoValido: false };
  const prazoData = new Date(prazoISO);
  return {
    prazoISO,
    diasUteisRestantes: diasUteisRestantesAte(prazoData, agora),
    prazoValido: prazoData.getTime() >= agora.getTime(),
  };
}

function sqlAuth() {
  return neon(process.env.DATABASE_URL!, { fetchOptions: { cache: "no-store" } });
}

// --- Usuário logado (memorizado por requisição) ---

export const getContextoCondominio = cache(async (): Promise<ContextoCondominio | null> => {
  const user = await currentUser();
  if (!user) return null;
  const email =
    user.emailAddresses.find((e) => e.id === user.primaryEmailAddressId)?.emailAddress
    ?? user.emailAddresses[0]?.emailAddress
    ?? "";
  const nome = user.fullName || email || "Usuário";
  if (!email) return { clerkUserId: user.id, email, nome, adminPlataforma: false, vinculos: [], usuario: null };

  const sql = sqlAuth();
  const [linhas, admins] = (await Promise.all([
    sql`
      SELECT m.id, m.condominio_id, c.nome AS condominio_nome, m.perfil, m.unidade_id, m.nome, m.clerk_user_id,
             m.conselheiro_admin_prazo_ate, m.conselheiro_admin_avisado,
             u.nome AS unidade_nome, t.nome AS torre_nome,
             (SELECT count(*)::int FROM cond_torres x WHERE x.condominio_id = m.condominio_id AND x.ativo) AS torres
      FROM cond_membros m
      JOIN cond_condominios c ON c.id = m.condominio_id AND c.ativo
      LEFT JOIN cond_unidades u ON u.id = m.unidade_id AND u.ativo
      LEFT JOIN cond_torres t ON t.id = u.torre_id
      WHERE lower(m.email) = lower(${email}) AND m.ativo
      ORDER BY c.nome
    `,
    sql`SELECT 1 FROM cond_admins_plataforma WHERE lower(email) = lower(${email})`,
  ])) as Record<string, any>[][];

  const vinculos: VinculoResumo[] = linhas.map((l) => ({
    membroId: Number(l.id), condominioId: Number(l.condominio_id), condominioNome: String(l.condominio_nome), perfil: l.perfil,
  }));
  const adminPlataforma = admins.length > 0;

  const escolhido = Number((await cookies()).get(COOKIE_CONDOMINIO)?.value);
  const linha = linhas.find((l) => Number(l.condominio_id) === escolhido) ?? linhas[0];
  if (!linha) return { clerkUserId: user.id, email, nome, adminPlataforma, vinculos, usuario: null };

  // Mantém nome e id do Clerk em dia no vínculo (para listas e e-mails).
  if (linha.nome !== nome || linha.clerk_user_id !== user.id) {
    await sql`UPDATE cond_membros SET nome = ${nome}, clerk_user_id = ${user.id} WHERE id = ${linha.id}`.catch(() => {});
  }

  const perfil: PerfilCondominio = ehPerfil(linha.perfil) ? linha.perfil : "condomino";
  const prazoISO = linha.conselheiro_admin_prazo_ate ? new Date(linha.conselheiro_admin_prazo_ate).toISOString() : null;
  const { diasUteisRestantes, prazoValido } = calcularPrazoConselheiroAdmin(prazoISO, new Date());

  // Aviso (e-mail único por ciclo) quando o prazo do conselheiro-admin está
  // a 7 dias úteis ou menos.
  if (perfil === "conselheiro_admin" && prazoValido && diasUteisRestantes !== null && diasUteisRestantes <= 7 && !linha.conselheiro_admin_avisado) {
    try {
      await enviarAvisoPrazoConselheiroAdmin(email, nome, diasUteisRestantes, new Date(prazoISO!));
      await sql`UPDATE cond_membros SET conselheiro_admin_avisado = true WHERE id = ${linha.id}`;
    } catch (err) {
      console.error("Falha ao notificar prazo de conselheiro-admin:", err);
    }
  }

  const unidade = linha.unidade_nome ? rotuloUnidade(linha.torre_nome, linha.unidade_nome, Number(linha.torres) > 1) : null;

  return {
    clerkUserId: user.id,
    email,
    nome,
    adminPlataforma,
    vinculos,
    usuario: {
      id: String(linha.id),
      clerkUserId: user.id,
      email,
      nome,
      perfil,
      condominioId: Number(linha.condominio_id),
      condominioNome: String(linha.condominio_nome),
      unidade,
      unidadeId: linha.unidade_nome ? Number(linha.unidade_id) : null,
      conselheiroAdminPrazoAte: prazoISO,
      diasUteisRestantes,
      conselheiroAdminPrazoValido: prazoValido,
      adminPlataforma,
    },
  };
});

// Usuário no condomínio em que está trabalhando; null se não estiver logado
// ou não tiver vínculo ativo com nenhum condomínio.
export async function getUsuarioCondominio(): Promise<UsuarioCondominio | null> {
  return (await getContextoCondominio())?.usuario ?? null;
}

// Edita (movimentar chamado, cadastros, configurações, avisos, reservas
// de terceiros, convidar/editar condômino). Só o síndico: o conselheiro
// acompanha tudo, mas não altera nada (dez/2026).
export function podeGerirChamados(perfil: PerfilCondominio): boolean {
  return perfil === "sindico";
}

// Escreve nota interna (visível só para a administração) nos chamados. O
// conselheiro usa para cobrar o síndico, por exemplo quando um prazo estoura.
export function podeEscreverNotaInterna(perfil: PerfilCondominio): boolean {
  return perfil === "sindico" || perfil === "conselheiro";
}

// Enxerga as telas administrativas (resumo, todos os chamados, lista de
// condôminos) — o síndico edita; conselheiro e conselheiro-admin só veem.
export function podeVisualizarAdmin(perfil: PerfilCondominio): boolean {
  return perfil === "sindico" || perfil === "conselheiro" || perfil === "conselheiro_admin";
}

export function podeCadastrarSindico(usuario: UsuarioCondominio): boolean {
  return usuario.perfil === "conselheiro_admin" && usuario.conselheiroAdminPrazoValido;
}
