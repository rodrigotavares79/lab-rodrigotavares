import { getContextoCondominio, type ContextoCondominio } from "@/lib/condominioAuth";

// Administrador da plataforma (cond_admins_plataforma): cria condomínios e
// faz manutenções que valem para todos. Não precisa participar de nenhum.
export async function exigirAdminPlataforma(): Promise<ContextoCondominio | null> {
  const contexto = await getContextoCondominio();
  return contexto?.adminPlataforma ? contexto : null;
}
