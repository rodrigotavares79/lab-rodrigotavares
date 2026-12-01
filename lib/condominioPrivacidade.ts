import { podeVisualizarAdmin, type UsuarioCondominio } from "@/lib/condominioAuth";
import { conectar } from "@/lib/condominioDados";

// Privacidade em chamados globais ("visíveis a todos").
//
// Um chamado global aparece para todos os condôminos, mas os dados de quem o
// abriu — nome, unidade, e-mail — e as fotos/PDFs enviados por outros
// moradores continuam restritos ao próprio autor e à administração
// (síndico, conselheiro e conselheiro-admin). Os demais condôminos veem o
// problema, o andamento e as respostas da administração, com o autor
// identificado só como "Morador".

export const ROTULO_MORADOR = "Morador";

type ChamadoBase = { aberto_por_email?: string | null };

// true quando quem está vendo é um condômino que NÃO abriu o chamado —
// ou seja, só está enxergando o chamado porque ele é global.
export function emVisaoRestrita(usuario: UsuarioCondominio, chamado: ChamadoBase): boolean {
  return !podeVisualizarAdmin(usuario.perfil) && chamado.aberto_por_email !== usuario.email;
}

// Remove os dados pessoais do autor de uma linha de chamado.
export function mascararAutorDoChamado<T extends Record<string, unknown>>(chamado: T): T {
  return {
    ...chamado,
    aberto_por_nome: ROTULO_MORADOR,
    aberto_por_unidade: null,
    aberto_por_email: undefined,
  };
}

// Descobre, entre os e-mails informados, quais pertencem à administração
// (síndico, conselheiro, conselheiro-admin). Usado para manter visível o
// nome de quem respondeu pela administração e ocultar o de moradores.
export async function emailsDaAdministracao(
  condominioId: number,
  emails: (string | null | undefined)[]
): Promise<Set<string>> {
  const unicos = Array.from(new Set(emails.filter((e): e is string => !!e).map((e) => e.toLowerCase())));
  const resultado = new Set<string>();
  if (unicos.length === 0) return resultado;
  const rows = (await conectar()`
    SELECT email FROM cond_membros
    WHERE condominio_id = ${condominioId} AND ativo
      AND perfil IN ('sindico', 'conselheiro', 'conselheiro_admin')
      AND lower(email) = ANY(${unicos}::text[])
  `) as { email: string }[];
  for (const r of rows) resultado.add(r.email.toLowerCase());
  return resultado;
}

// Nome a exibir para um autor (de mensagem, anexo ou movimentação) quando o
// condômino está em visão restrita: ele mesmo e a administração aparecem
// pelo nome; qualquer outro morador vira "Morador".
export function nomeVisivel(
  autorEmail: string | null | undefined,
  autorNome: string | null | undefined,
  usuario: UsuarioCondominio,
  administracao: Set<string>
): string | null {
  if (!autorEmail) return autorNome ?? null;
  if (autorEmail.toLowerCase() === usuario.email.toLowerCase() || administracao.has(autorEmail.toLowerCase())) return autorNome ?? null;
  return ROTULO_MORADOR;
}
