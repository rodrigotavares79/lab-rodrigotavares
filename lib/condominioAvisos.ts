// Regras dos avisos do quadro (comunicados da administração).
// Funções puras, testadas em tests/condominioAvisos.test.mts.

// Sem imports de outros módulos do projeto, para os testes rodarem direto
// no Node.

export const CATEGORIAS_AVISO = ["Administração", "Manutenção", "Comunidade"] as const;
export const ASSINATURAS_AVISO = ["Síndico", "Administração", "Conselho", "Portaria"] as const;

export type EntradaAviso = {
  titulo: string;
  corpo: string;
  categoria: string;
  assinatura: string;
  fixado: boolean;
  exibirAte: string | null;
};

const FORMATO_DATA = /^\d{4}-\d{2}-\d{2}$/;

export function lerAviso(body: Record<string, unknown>, hoje: string): { ok: true; aviso: EntradaAviso } | { ok: false; erro: string } {
  if (typeof body.titulo !== "string" || !body.titulo.trim()) return { ok: false, erro: "Título: informe um título." };
  if (body.titulo.trim().length > 120) return { ok: false, erro: "Título: use no máximo 120 caracteres." };
  if (typeof body.corpo !== "string" || !body.corpo.trim()) return { ok: false, erro: "Escreva o texto do aviso." };
  if (body.corpo.trim().length > 5000) return { ok: false, erro: "O texto do aviso pode ter no máximo 5.000 caracteres." };
  if (!(CATEGORIAS_AVISO as readonly string[]).includes(String(body.categoria))) {
    return { ok: false, erro: `Categoria inválida. Use uma de: ${CATEGORIAS_AVISO.join(", ")}.` };
  }
  if (!(ASSINATURAS_AVISO as readonly string[]).includes(String(body.assinatura))) {
    return { ok: false, erro: `Assinatura inválida. Use uma de: ${ASSINATURAS_AVISO.join(", ")}.` };
  }
  let exibirAte: string | null = null;
  if (body.exibirAte !== undefined && body.exibirAte !== null && body.exibirAte !== "") {
    if (typeof body.exibirAte !== "string" || !FORMATO_DATA.test(body.exibirAte)) return { ok: false, erro: "Data de \"exibir até\" inválida." };
    if (body.exibirAte < hoje) return { ok: false, erro: "A data de \"exibir até\" não pode estar no passado." };
    exibirAte = body.exibirAte;
  }
  return {
    ok: true,
    aviso: {
      titulo: String(body.titulo).trim(),
      corpo: String(body.corpo).trim(),
      categoria: String(body.categoria),
      assinatura: String(body.assinatura),
      fixado: body.fixado === true,
      exibirAte,
    },
  };
}

// Aparece no Início: não arquivado e dentro da data de exibição.
export function avisoVisivel(a: { arquivado_em: string | null; exibir_ate: string | null }, hoje: string): boolean {
  return !a.arquivado_em && (!a.exibir_ate || a.exibir_ate >= hoje);
}

// Usuários do Clerk que pertencem ao condomínio. O mesmo Clerk atende
// outros sistemas do Lab, então só conta quem tem perfil ou unidade do
// condomínio gravados no cadastro.
export function ehUsuarioDoCondominio(metadata: Record<string, unknown>): boolean {
  return typeof metadata.perfilCondominio === "string" || metadata.unidadeCondominioId != null || typeof metadata.unidadeCondominio === "string";
}
