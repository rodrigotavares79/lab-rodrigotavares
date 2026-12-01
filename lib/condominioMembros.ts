import { clerkClient } from "@clerk/nextjs/server";
import type { Sql } from "@/lib/condominioDados";
import { calcularPrazoConselheiroAdmin, type PerfilCondominio } from "@/lib/condominioAuth";
import { rotuloUnidade } from "@/lib/condominioRegras";

// Vínculos (cond_membros) de um condomínio, no formato da tela Condôminos.
export async function listarMembros(sql: Sql, condominioId: number) {
  const rows = (await sql`
    SELECT m.id, m.email, m.nome, m.perfil, m.unidade_id, m.conselheiro_admin_prazo_ate,
           u.nome AS unidade_nome, t.nome AS torre_nome,
           (SELECT count(*)::int FROM cond_torres x WHERE x.condominio_id = m.condominio_id AND x.ativo) AS torres
    FROM cond_membros m
    LEFT JOIN cond_unidades u ON u.id = m.unidade_id
    LEFT JOIN cond_torres t ON t.id = u.torre_id
    WHERE m.condominio_id = ${condominioId} AND m.ativo
    ORDER BY CASE m.perfil WHEN 'sindico' THEN 0 WHEN 'conselheiro_admin' THEN 1 WHEN 'conselheiro' THEN 2 ELSE 3 END,
             lower(COALESCE(m.nome, m.email))
  `) as Record<string, any>[];
  const agora = new Date();
  return rows.map((r) => {
    const prazoISO = r.conselheiro_admin_prazo_ate ? new Date(r.conselheiro_admin_prazo_ate).toISOString() : null;
    const { diasUteisRestantes, prazoValido } = calcularPrazoConselheiroAdmin(prazoISO, agora);
    return {
      id: String(r.id),
      nome: r.nome || r.email,
      email: r.email,
      perfil: r.perfil as PerfilCondominio,
      unidade: r.unidade_nome ? rotuloUnidade(r.torre_nome, r.unidade_nome, Number(r.torres) > 1) : "",
      unidadeId: r.unidade_id ? Number(r.unidade_id) : null,
      conselheiroAdminPrazoAte: prazoISO,
      diasUteisRestantes,
      conselheiroAdminPrazoValido: prazoValido,
    };
  });
}

// E-mails dos membros ativos de um condomínio com os perfis pedidos.
export async function emailsPorPerfil(sql: Sql, condominioId: number, perfis: PerfilCondominio[]) {
  const rows = (await sql`
    SELECT email, COALESCE(nome, email) AS nome FROM cond_membros
    WHERE condominio_id = ${condominioId} AND ativo AND perfil = ANY(${perfis}::text[])
  `) as { email: string; nome: string }[];
  return rows;
}

// Convite do Clerk para quem ainda não tem conta (o Lab é fechado a
// cadastro público). Quem já tem conta só ganha o vínculo novo.
export async function convidarSeNecessario(email: string): Promise<"convidado" | "ja_tem_conta"> {
  const client = await clerkClient();
  const { data } = await client.users.getUserList({ emailAddress: [email], limit: 1 });
  if (data.length > 0) return "ja_tem_conta";
  try {
    await client.invitations.createInvitation({ emailAddress: email, ignoreExisting: true });
  } catch (err: any) {
    // Convite pendente para o mesmo e-mail não é erro.
    const codigo = err?.errors?.[0]?.code;
    if (codigo !== "duplicate_record") throw err;
  }
  return "convidado";
}

export function ehViolacaoUnica(err: unknown, indice: string): boolean {
  const e = err as { code?: string; constraint?: string; message?: string };
  return e?.code === "23505" && (e.constraint === indice || (e.message ?? "").includes(indice));
}
