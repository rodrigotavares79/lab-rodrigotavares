import { conectar } from "@/lib/condominioDados";

// E-mails de todas as pessoas com vínculo ativo no condomínio (moradores,
// conselho e síndico). Pessoas de outros condomínios ou só de outros
// sistemas do Lab ficam de fora.
export async function emailsDosMoradores(condominioId: number): Promise<string[]> {
  const rows = (await conectar()`
    SELECT DISTINCT lower(email) AS email FROM cond_membros WHERE condominio_id = ${condominioId} AND ativo
  `) as { email: string }[];
  return rows.map((r) => r.email);
}
