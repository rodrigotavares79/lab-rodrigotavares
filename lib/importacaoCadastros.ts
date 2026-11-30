// B31 · Importação em lote de unidades, localidades e projetos por arquivo
// (CSV do Excel ou do Google Sheets). Módulo puro: monta o plano (o que será
// criado, o que já existe e o que tem erro, linha a linha) sem gravar nada.
// A rota POST /api/importar-cadastros usa o plano para simular (prévia) e para
// gravar. Testes em tests/importacaoCadastros.test.mts.
//
// Sem imports, como os outros módulos testados com node --test: as regras de
// nome, nível e tipo repetem as de lib/estruturaRegras.ts.

export type CadastroImportavel = "unidade" | "localidade" | "projeto";

// B33: mesmos níveis e graus de lib/estruturaRegras.ts (mãe com grau menor).
const NIVEIS = ["Presidência", "Hiperintendência", "Superintendência", "Diretoria", "Gerência Geral", "Gerência Executiva", "Gerência", "Área"] as const;
type Nivel = (typeof NIVEIS)[number];
const GRAU: Record<Nivel, number> = {
  Presidência: 1, Hiperintendência: 2, Superintendência: 2, Diretoria: 2,
  "Gerência Geral": 3, "Gerência Executiva": 3, Gerência: 4, Área: 5,
};
const TIPOS = ["Sede", "Escola", "Clube", "Unidade de negócio", "Data center", "Outro"];
const UFS = "AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO".split(" ");
export const LIMITE_LINHAS = 500;

export const sem = (s: unknown) =>
  String(s ?? "")
    .trim()
    .replace(/\s+/g, " ")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
const limpo = (s: unknown) => String(s ?? "").trim().replace(/\s+/g, " ");

/** Cabeçalhos aceitos (sem acento, minúsculos) → campo. */
export const COLUNAS: Record<CadastroImportavel, Record<string, string>> = {
  unidade: {
    nivel: "nivel", "nível": "nivel",
    nome: "nome", unidade: "nome",
    sigla: "sigla",
    "pertence a": "pai", "unidade mae": "pai", "unidade-mae": "pai", "unidade superior": "pai", pai: "pai", "subordinada a": "pai",
    responsavel: "responsavelNome", "nome do responsavel": "responsavelNome",
    "e-mail do responsavel": "responsavelEmail", "email do responsavel": "responsavelEmail", "e-mail": "responsavelEmail", email: "responsavelEmail",
  },
  localidade: { nome: "nome", localidade: "nome", tipo: "tipo", cidade: "cidade", municipio: "cidade", uf: "uf", estado: "uf" },
  projeto: { nome: "nome", projeto: "nome", descricao: "descricao" },
};

/** Converte as linhas lidas do arquivo (cabeçalho → valor) para os campos do cadastro. */
export function mapearLinhas(cadastro: CadastroImportavel, linhas: Record<string, unknown>[]): { linhas: Record<string, string>[]; faltando: string | null } {
  const mapa = COLUNAS[cadastro];
  const res = linhas.map((l) => {
    const o: Record<string, string> = {};
    for (const [k, v] of Object.entries(l)) {
      const campo = mapa[sem(k)];
      if (campo && o[campo] === undefined) o[campo] = limpo(v);
    }
    return o;
  });
  const temNome = res.some((r) => r.nome);
  if (!temNome) return { linhas: res, faltando: `Não encontrei a coluna "Nome" no arquivo. Baixe o modelo e confira o cabeçalho.` };
  if (cadastro === "unidade" && !res.some((r) => r.nivel)) return { linhas: res, faltando: `Não encontrei a coluna "Nível" no arquivo.` };
  if (cadastro === "localidade" && !res.some((r) => r.tipo)) return { linhas: res, faltando: `Não encontrei a coluna "Tipo" no arquivo.` };
  return { linhas: res, faltando: null };
}

export type UnidadeExistente = { id: number; nome: string; sigla: string | null; nivel: string; pai_id: number | null; ativo: boolean };
type Ref = { existente: number } | { novo: number } | null;

export type ItemPlano = {
  /** Linha do arquivo (1 = primeira linha de dados, como no Excel sem o cabeçalho... somada 1: linha 2 da planilha). */
  linha: number;
  nome: string;
  situacao: "criar" | "existe" | "erro";
  motivo?: string;
  dados: Record<string, any>;
};

export type Plano = { itens: ItemPlano[]; criar: number; existentes: number; erros: number };

function resumo(itens: ItemPlano[]): Plano {
  return {
    itens,
    criar: itens.filter((i) => i.situacao === "criar").length,
    existentes: itens.filter((i) => i.situacao === "existe").length,
    erros: itens.filter((i) => i.situacao === "erro").length,
  };
}

function nomeValido(nome: string, min: number): string | null {
  if (nome.length < min) return `Nome com menos de ${min} caracteres.`;
  if (nome.length > 120) return "Nome com mais de 120 caracteres.";
  return null;
}

/** Projetos e localidades: lista plana, nome único. Linhas repetidas no arquivo valem uma vez. */
export function planejarLista(cadastro: "projeto" | "localidade", linhas: Record<string, string>[], existentes: { nome: string; ativo: boolean }[]): Plano {
  const vistos = new Map<string, number>();
  const itens: ItemPlano[] = linhas.map((l, i) => {
    const linha = i + 2;
    const nome = limpo(l.nome);
    const item: ItemPlano = { linha, nome, situacao: "criar", dados: {} };
    const erroNome = nomeValido(nome, cadastro === "projeto" ? 3 : 2);
    if (erroNome) return { ...item, situacao: "erro", motivo: erroNome };
    const chave = sem(nome);
    const ja = existentes.find((e) => sem(e.nome) === chave);
    if (ja) return ja.ativo ? { ...item, situacao: "existe", motivo: "Já cadastrado." } : { ...item, situacao: "erro", motivo: `"${ja.nome}" existe e está inativo: reative na tela.` };
    if (vistos.has(chave)) return { ...item, situacao: "erro", motivo: `Repetido no arquivo (linha ${vistos.get(chave)}).` };
    vistos.set(chave, linha);
    if (cadastro === "projeto") return { ...item, dados: { nome, descricao: limpo(l.descricao).slice(0, 1000) || null } };
    const tipo = TIPOS.find((t) => sem(t) === sem(l.tipo));
    if (!tipo) return { ...item, situacao: "erro", motivo: `Tipo "${l.tipo ?? ""}" inválido. Use: ${TIPOS.join(", ")}.` };
    const uf = limpo(l.uf).toUpperCase();
    if (uf && !UFS.includes(uf)) return { ...item, situacao: "erro", motivo: `UF "${uf}" inválida.` };
    return { ...item, dados: { nome, tipo, cidade: limpo(l.cidade).slice(0, 80) || null, uf: uf || null } };
  });
  return resumo(itens);
}

/**
 * Unidades: cada linha diz o nível e a quem pertence ("Pertence a"), pelo
 * nome, pela sigla ou pelo caminho ("Diretoria de TI > Gerência de Infra").
 * A mãe pode já existir ou estar no próprio arquivo, em qualquer linha.
 */
export function planejarUnidades(linhas: Record<string, string>[], existentes: UnidadeExistente[]): Plano {
  type Candidata = { ref: Ref; nome: string; sigla: string | null; nivel: Nivel; pai: Ref; ativo: boolean };
  const pool: Candidata[] = existentes.map((u) => ({
    ref: { existente: u.id },
    nome: u.nome,
    sigla: u.sigla,
    nivel: u.nivel as Nivel,
    pai: u.pai_id ? { existente: u.pai_id } : null,
    ativo: u.ativo,
  }));
  const mesmaRef = (a: Ref, b: Ref) =>
    a === null || b === null ? a === b : "existente" in a && "existente" in b ? a.existente === b.existente : "novo" in a && "novo" in b ? a.novo === b.novo : false;

  const itens: ItemPlano[] = linhas.map((l, i) => ({ linha: i + 2, nome: limpo(l.nome), situacao: "criar" as const, dados: {} }));
  // Valida nível e nome; processa por nível para a mãe vir antes da filha.
  const ordem = linhas
    .map((l, i) => ({ l, i, nivel: NIVEIS.find((n) => sem(n) === sem(l.nivel)) }))
    .sort((a, b) => (a.nivel ? GRAU[a.nivel] : 9) - (b.nivel ? GRAU[b.nivel] : 9) || a.i - b.i);

  const achar = (texto: string, filha: Nivel): { ref?: Ref; erro?: string } => {
    const partes = texto.split(/\s*(?:>|›|\/)\s*/).filter(Boolean);
    const alvo = partes[partes.length - 1];
    let cands = pool.filter((c) => GRAU[c.nivel] < GRAU[filha] && (sem(c.nome) === sem(alvo) || (c.sigla && sem(c.sigla) === sem(alvo))));
    if (partes.length > 1 && cands.length > 1) {
      const avo = partes[partes.length - 2];
      cands = cands.filter((c) => pool.some((p) => mesmaRef(p.ref, c.pai) && (sem(p.nome) === sem(avo) || (p.sigla && sem(p.sigla) === sem(avo)))));
    }
    if (cands.length === 0) {
      const mesmoNome = pool.find((c) => sem(c.nome) === sem(alvo) || (c.sigla && sem(c.sigla) === sem(alvo)));
      return {
        erro: mesmoNome
          ? `"${mesmoNome.nome}" é ${mesmoNome.nivel} e não pode ficar acima de uma ${filha}.`
          : `Unidade-mãe "${texto}" não encontrada (nem no sistema, nem no arquivo).`,
      };
    }
    if (cands.length > 1) return { erro: `Há mais de uma unidade "${alvo}": use a sigla ou o caminho (ex.: "Unidade X > ${alvo}").` };
    if (!cands[0].ativo) return { erro: `A unidade "${cands[0].nome}" está inativa.` };
    return { ref: cands[0].ref };
  };

  for (const { l, i, nivel } of ordem) {
    const item = itens[i];
    const erroNome = nomeValido(item.nome, 2);
    if (erroNome) Object.assign(item, { situacao: "erro", motivo: erroNome });
    else if (!nivel) Object.assign(item, { situacao: "erro", motivo: `Nível "${l.nivel ?? ""}" inválido. Use: ${NIVEIS.join(", ")}.` });
    if (item.situacao === "erro") continue;

    // Presidência no topo; grau 2 (Hiper/Superintendência, Diretoria) pode
    // ficar no topo ou sob a Presidência; os demais precisam de mãe.
    let pai: Ref = null;
    if (nivel === "Presidência" && l.pai) {
      Object.assign(item, { situacao: "erro", motivo: 'A Presidência fica no topo: deixe "Pertence a" vazio.' });
      continue;
    }
    if (l.pai) {
      const r = achar(l.pai, nivel!);
      if (r.erro) {
        Object.assign(item, { situacao: "erro", motivo: r.erro });
        continue;
      }
      pai = r.ref!;
    } else if (GRAU[nivel!] >= 3) {
      Object.assign(item, { situacao: "erro", motivo: `Informe em "Pertence a" a unidade acima desta ${nivel}.` });
      continue;
    }
    const igual = pool.find((c) => mesmaRef(c.pai, pai) && sem(c.nome) === sem(item.nome));
    if (igual) {
      if ("novo" in (igual.ref as object)) Object.assign(item, { situacao: "erro", motivo: `Repetida no arquivo (linha ${(igual.ref as { novo: number }).novo + 2}).` });
      else if (!igual.ativo) Object.assign(item, { situacao: "erro", motivo: `"${igual.nome}" existe e está inativa: reative na tela.` });
      else Object.assign(item, { situacao: "existe", motivo: "Já cadastrada." });
      if (item.situacao === "existe") continue;
      continue;
    }
    const email = limpo(l.responsavelEmail);
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      Object.assign(item, { situacao: "erro", motivo: `E-mail do responsável "${email}" inválido.` });
      continue;
    }
    item.dados = { nome: item.nome, nivel, sigla: limpo(l.sigla).slice(0, 20) || null, pai, responsavelNome: limpo(l.responsavelNome).slice(0, 120) || null, responsavelEmail: email || null };
    pool.push({ ref: { novo: i }, nome: item.nome, sigla: item.dados.sigla, nivel: nivel!, pai, ativo: true });
  }
  // Filha de uma linha com erro não pode ser criada.
  let mudou = true;
  while (mudou) {
    mudou = false;
    for (const it of itens) {
      const pai = it.dados?.pai as Ref;
      if (it.situacao === "criar" && pai && "novo" in pai && itens[pai.novo].situacao === "erro") {
        Object.assign(it, { situacao: "erro", motivo: `A unidade-mãe (linha ${pai.novo + 2}) tem erro.` });
        mudou = true;
      }
    }
  }
  return resumo(itens);
}

/** Ordem de gravação das unidades: mães antes das filhas. */
export function ordemDeGravacao(plano: Plano): number[] {
  const idx = plano.itens.map((_, i) => i).filter((i) => plano.itens[i].situacao === "criar");
  return idx.sort((a, b) => GRAU[plano.itens[a].dados.nivel as Nivel] - GRAU[plano.itens[b].dados.nivel as Nivel] || a - b);
}
