// Documentos do condomínio (regimento, normas, contratos, atas...).
// Regras puras, sem banco — testadas em tests/condominioDocumentos.test.mts.
// Sem imports com "@/" para o teste rodar direto no node.

export const CATEGORIAS_DOCUMENTO = [
  { valor: "regimento", rotulo: "Regimento e convenção" },
  { valor: "normas", rotulo: "Normas e regulamentos" },
  { valor: "contratos", rotulo: "Contratos" },
  { valor: "atas", rotulo: "Atas de assembleia" },
  { valor: "financeiro", rotulo: "Prestação de contas" },
  { valor: "outros", rotulo: "Outros" },
] as const;

export type CategoriaDocumento = (typeof CATEGORIAS_DOCUMENTO)[number]["valor"];

export const VISIBILIDADES_DOCUMENTO = [
  { valor: "todos", rotulo: "Todos os moradores" },
  { valor: "administracao", rotulo: "Só a administração" },
] as const;

export type VisibilidadeDocumento = (typeof VISIBILIDADES_DOCUMENTO)[number]["valor"];

// A Vercel limita o corpo de cada requisição a 4,5 MB; o arquivo passa pelo
// servidor (que confere a permissão), então o limite fica um pouco abaixo.
export const TAMANHO_MAXIMO_DOCUMENTO = 4 * 1024 * 1024;

export const TIPOS_DOCUMENTO: Record<string, string> = {
  "application/pdf": "PDF",
  "application/msword": "Word",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "Word",
  "application/vnd.ms-excel": "Excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "Excel",
  "application/vnd.oasis.opendocument.text": "Documento",
  "application/vnd.oasis.opendocument.spreadsheet": "Planilha",
  "image/jpeg": "Imagem",
  "image/png": "Imagem",
};

// Alguns navegadores mandam o tipo vazio (ou genérico) para .docx/.xlsx:
// nesse caso o tipo sai da extensão do nome.
const TIPO_POR_EXTENSAO: Record<string, string> = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  odt: "application/vnd.oasis.opendocument.text",
  ods: "application/vnd.oasis.opendocument.spreadsheet",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
};

export const EXTENSOES_ACEITAS = Object.keys(TIPO_POR_EXTENSAO).map((e) => "." + e).join(",");

export function tipoDoArquivo(nome: string, tipoInformado: string): string | null {
  if (tipoInformado && TIPOS_DOCUMENTO[tipoInformado]) return tipoInformado;
  const ext = nome.toLowerCase().split(".").pop() ?? "";
  return TIPO_POR_EXTENSAO[ext] ?? null;
}

export function rotuloCategoria(valor: string): string {
  return CATEGORIAS_DOCUMENTO.find((c) => c.valor === valor)?.rotulo ?? "Outros";
}

export function rotuloTipo(tipo: string): string {
  return TIPOS_DOCUMENTO[tipo] ?? "Arquivo";
}

export function tamanhoLegivel(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} MB`;
}

export type PerfilLeitor = "sindico" | "conselheiro" | "conselheiro_admin" | "condomino";

// Documento "só a administração": síndico, conselheiros e conselheiro-admin.
export function podeVerDocumento(perfil: PerfilLeitor, visibilidade: string): boolean {
  if (visibilidade === "todos") return true;
  return perfil === "sindico" || perfil === "conselheiro" || perfil === "conselheiro_admin";
}

export type DadosDocumento = {
  titulo: string;
  categoria: CategoriaDocumento;
  visibilidade: VisibilidadeDocumento;
  descricao: string | null;
  dataDocumento: string | null;
};

// Lê e valida os campos do documento (vindos de formulário ou JSON).
export function lerDocumento(dados: Record<string, unknown>, hoje: string):
  { ok: true; documento: DadosDocumento } | { ok: false; erro: string } {
  const texto = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  const titulo = texto(dados.titulo);
  if (titulo.length < 3) return { ok: false, erro: "Informe o título do documento (mínimo 3 letras)." };
  if (titulo.length > 150) return { ok: false, erro: "Título muito longo (máximo 150 caracteres)." };

  const categoria = texto(dados.categoria);
  if (!CATEGORIAS_DOCUMENTO.some((c) => c.valor === categoria)) return { ok: false, erro: "Escolha a categoria do documento." };

  const visibilidade = texto(dados.visibilidade) || "todos";
  if (!VISIBILIDADES_DOCUMENTO.some((v) => v.valor === visibilidade)) return { ok: false, erro: "Escolha quem pode ver o documento." };

  const descricao = texto(dados.descricao);
  if (descricao.length > 1000) return { ok: false, erro: "Descrição muito longa (máximo 1.000 caracteres)." };

  const data = texto(dados.dataDocumento);
  if (data) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data) || Number.isNaN(Date.parse(data + "T12:00:00Z"))) {
      return { ok: false, erro: "Data do documento inválida." };
    }
    if (data > hoje) return { ok: false, erro: "A data do documento não pode ser futura." };
  }

  return {
    ok: true,
    documento: {
      titulo,
      categoria: categoria as CategoriaDocumento,
      visibilidade: visibilidade as VisibilidadeDocumento,
      descricao: descricao || null,
      dataDocumento: data || null,
    },
  };
}

export function validarArquivoDocumento(nome: string, tipoInformado: string, tamanho: number):
  { ok: true; tipo: string } | { ok: false; erro: string } {
  if (!nome || tamanho <= 0) return { ok: false, erro: "Selecione o arquivo." };
  const tipo = tipoDoArquivo(nome, tipoInformado);
  if (!tipo) return { ok: false, erro: "Tipo de arquivo não aceito. Envie PDF, Word, Excel ou imagem (JPG/PNG)." };
  if (tamanho > TAMANHO_MAXIMO_DOCUMENTO) {
    return { ok: false, erro: "Arquivo muito grande — o limite é 4 MB. Para PDF escaneado, reduza a resolução ou divida o arquivo." };
  }
  return { ok: true, tipo };
}

// Nome usado no download: o nome original, sem caracteres que quebrem o
// cabeçalho. O cabeçalho completo leva também a forma UTF-8 (RFC 5987).
export function cabecalhoDownload(nomeOriginal: string, baixar: boolean): string {
  const nome = (nomeOriginal || "documento").replace(/[\r\n"\\/]/g, "").slice(-150) || "documento";
  const ascii = nome.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\x20-\x7e]/g, "_");
  return `${baixar ? "attachment" : "inline"}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(nome)}`;
}
