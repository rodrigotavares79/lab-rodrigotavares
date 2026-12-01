import { clerkClient } from "@clerk/nextjs/server";
import { ehUsuarioDoCondominio } from "@/lib/condominioAvisos";

// E-mails de todos os usuários do condomínio (moradores, conselho e
// síndico), lidos do Clerk. Usuários só de outros sistemas do Lab ficam de
// fora (ver ehUsuarioDoCondominio).
export async function emailsDosMoradores(): Promise<string[]> {
  const client = await clerkClient();
  const emails: string[] = [];
  for (let offset = 0; offset < 5000; offset += 500) {
    const { data } = await client.users.getUserList({ limit: 500, offset });
    for (const u of data) {
      if (u.banned || !ehUsuarioDoCondominio((u.publicMetadata ?? {}) as Record<string, unknown>)) continue;
      const email = u.emailAddresses.find((e) => e.id === u.primaryEmailAddressId)?.emailAddress ?? u.emailAddresses[0]?.emailAddress;
      if (email) emails.push(email);
    }
    if (data.length < 500) break;
  }
  return emails;
}
