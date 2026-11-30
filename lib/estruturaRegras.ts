// B30 · Unidade organizacional (Diretoria -> Gerência -> Área) e localidade.
// Módulo puro, usado pelas rotas, pelas telas e pelos testes
// (tests/estruturaRegras.test.mts). Schema em db/migrations/0038.

// Sem imports (como os demais módulos testados com node --test): as duas
// funções de nome repetem as de lib/projetosRegras.ts.
export function normalizarNome(nome: unknown): string {
  return typeof nome === "string" ? nome.trim().replace(/\s+/g, " ") : "";
}
export function chaveNome(nome: string): string {
  return normalizarNome(nome).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

export const NIVEIS_UNIDADE = ["Diretoria", "Gerência", "Área"] as const;
export type NivelUnidade = (typeof NIVEIS_UNIDADE)[number];
/** Nível que a unidade-mãe precisa ter. Diretoria não tem mãe. */
export const NIVEL_PAI: Record<NivelUnidade, NivelUnidade | null> = { Diretoria: null, Gerência: "Diretoria", Área: "Gerência" };

export const TIPOS_LOCALIDADE = ["Sede", "Escola", "Clube", "Unidade de negócio", "Data center", "Outro"] as const;
export const UFS = ["AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA", "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO"] as const;

export type Unidade = { id: number; nome: string; sigla?: string | null; nivel: NivelUnidade; pai_id: number | null; ativo: boolean };

function validarNome(nome: unknown, rotulo: string): string | null {
  const n = normalizarNome(nome);
  if (n.length < 2) return `Informe o nome ${rotulo} com pelo menos 2 caracteres.`;
  if (n.length > 120) return `Use no máximo 120 caracteres no nome ${rotulo}.`;
  return null;
}

/**
 * Valida uma unidade nova ou alterada: nível conhecido, mãe do nível certo
 * (Gerência sob Diretoria, Área sob Gerência), mãe ativa e nome sem repetir
 * entre as irmãs.
 */
export function validarUnidade(d: { id?: number; nome?: unknown; nivel?: unknown; paiId?: unknown }, unidades: Unidade[]): string | null {
  const erroNome = validarNome(d.nome, "da unidade");
  if (erroNome) return erroNome;
  if (!NIVEIS_UNIDADE.includes(d.nivel as NivelUnidade)) return "Escolha o nível: Diretoria, Gerência ou Área.";
  const nivel = d.nivel as NivelUnidade;
  const esperado = NIVEL_PAI[nivel];
  const paiId = d.paiId === null || d.paiId === undefined || d.paiId === "" ? null : Number(d.paiId);
  if (!esperado) {
    if (paiId !== null) return "Diretoria fica no topo: não tem unidade acima.";
  } else {
    const pai = unidades.find((u) => u.id === paiId);
    if (!pai) return `Escolha a ${esperado} a que esta ${nivel} pertence.`;
    if (pai.nivel !== esperado) return `Uma ${nivel} fica abaixo de uma ${esperado}.`;
    if (!pai.ativo) return `A ${esperado} escolhida está inativa.`;
  }
  const chave = chaveNome(String(d.nome));
  const irma = unidades.find((u) => u.id !== d.id && (u.pai_id ?? null) === paiId && chaveNome(u.nome) === chave);
  if (irma) return `Já existe "${irma.nome}" nesse ponto da estrutura.`;
  return null;
}

/** Caminho legível: "Diretoria de Tecnologia › Gerência de Infraestrutura › Redes". */
export function caminhoUnidade(id: number | null | undefined, unidades: Unidade[]): string {
  const porId = new Map(unidades.map((u) => [u.id, u]));
  const partes: string[] = [];
  let atual = id != null ? porId.get(id) : undefined;
  for (let i = 0; atual && i < 5; i++) {
    partes.unshift(atual.sigla || atual.nome);
    atual = atual.pai_id != null ? porId.get(atual.pai_id) : undefined;
  }
  return partes.join(" › ");
}

/** A unidade e todas as que estão abaixo dela (para relatórios que somam a árvore). */
export function unidadeEDescendentes(id: number, unidades: Unidade[]): number[] {
  const filhos = new Map<number, number[]>();
  for (const u of unidades) if (u.pai_id != null) filhos.set(u.pai_id, [...(filhos.get(u.pai_id) ?? []), u.id]);
  const res: number[] = [];
  const fila = [id];
  while (fila.length) {
    const x = fila.shift()!;
    if (res.includes(x)) continue;
    res.push(x);
    fila.push(...(filhos.get(x) ?? []));
  }
  return res;
}

/** Lista em ordem de árvore (Diretoria, suas Gerências, suas Áreas...), com a profundidade. */
export function arvoreOrdenada<T extends Unidade>(unidades: T[]): (T & { profundidade: number })[] {
  const porPai = new Map<number | null, T[]>();
  for (const u of unidades) porPai.set(u.pai_id ?? null, [...(porPai.get(u.pai_id ?? null) ?? []), u]);
  for (const l of porPai.values()) l.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  const res: (T & { profundidade: number })[] = [];
  const visitar = (pai: number | null, prof: number) => {
    for (const u of porPai.get(pai) ?? []) {
      res.push({ ...u, profundidade: prof });
      if (prof < 3) visitar(u.id, prof + 1);
    }
  };
  visitar(null, 0);
  return res;
}

/** Não desativa unidade com unidades ativas abaixo (desative de baixo para cima). */
export function podeDesativarUnidade(id: number, unidades: Unidade[]): string | null {
  const ativasAbaixo = unidades.filter((u) => u.pai_id === id && u.ativo);
  return ativasAbaixo.length
    ? `Desative antes as unidades abaixo dela: ${ativasAbaixo.map((u) => u.nome).join(", ")}.`
    : null;
}

export function validarLocalidade(d: { nome?: unknown; tipo?: unknown; cidade?: unknown; uf?: unknown }): string | null {
  const erroNome = validarNome(d.nome, "da localidade");
  if (erroNome) return erroNome;
  if (!TIPOS_LOCALIDADE.includes(d.tipo as any)) return "Escolha o tipo da localidade.";
  if (d.uf !== undefined && d.uf !== null && d.uf !== "" && !UFS.includes(String(d.uf).toUpperCase() as any)) return "UF inválida.";
  if (typeof d.cidade === "string" && d.cidade.trim().length > 80) return "Use no máximo 80 caracteres na cidade.";
  return null;
}

export const CADASTROS_SOLICITAVEIS = ["projeto", "unidade", "localidade"] as const;
export type CadastroSolicitavel = (typeof CADASTROS_SOLICITAVEIS)[number];
export const ROTULO_CADASTRO: Record<CadastroSolicitavel, string> = { projeto: "projeto", unidade: "unidade organizacional", localidade: "localidade" };

/** Pedido de inclusão de projeto, unidade ou localidade. */
export function validarSolicitacaoCadastro(
  d: { cadastro?: unknown; nome?: unknown; justificativa?: unknown; nivel?: unknown; paiId?: unknown; tipoLocalidade?: unknown; uf?: unknown },
  unidades: Unidade[]
): string | null {
  if (!CADASTROS_SOLICITAVEIS.includes(d.cadastro as CadastroSolicitavel)) return "Cadastro inválido.";
  const erroNome = validarNome(d.nome, d.cadastro === "projeto" ? "do projeto" : d.cadastro === "unidade" ? "da unidade" : "da localidade");
  if (erroNome) return erroNome;
  const j = typeof d.justificativa === "string" ? d.justificativa.trim() : "";
  if (j.length < 10) return "Explique em pelo menos 10 caracteres para que o cadastro é necessário.";
  if (d.cadastro === "unidade") {
    if (!NIVEIS_UNIDADE.includes(d.nivel as NivelUnidade)) return "Diga se é Diretoria, Gerência ou Área.";
    const esperado = NIVEL_PAI[d.nivel as NivelUnidade];
    if (esperado) {
      const pai = unidades.find((u) => u.id === Number(d.paiId));
      if (!pai || pai.nivel !== esperado) return `Indique a ${esperado} a que ela pertence.`;
    }
  }
  if (d.cadastro === "localidade" && d.tipoLocalidade && !TIPOS_LOCALIDADE.includes(d.tipoLocalidade as any)) return "Tipo de localidade inválido.";
  if (d.cadastro === "localidade" && d.uf && !UFS.includes(String(d.uf).toUpperCase() as any)) return "UF inválida.";
  return null;
}

// ---- B32 · unidade, localidade e projeto nos cadastros ----

/** Ativo e risco combinam se algum dos dois não tem projeto ou se o projeto é o mesmo. */
export function ativoCompativel(riscoProjetoId: number | null | undefined, ativoProjetoId: number | null | undefined): boolean {
  if (riscoProjetoId === null || riscoProjetoId === undefined || ativoProjetoId === null || ativoProjetoId === undefined) return true;
  return Number(riscoProjetoId) === Number(ativoProjetoId);
}

/** Converte o id vindo do formulário: vazio vira null; texto não numérico vira NaN. */
export function idOpcional(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isInteger(n) && n > 0 ? n : NaN;
}

/**
 * Confere unidade, localidade e projeto escolhidos num cadastro.
 * `ativos*` são os registros que existem e estão ativos; `atuais` são os que
 * o registro já tinha (podem estar inativos, então são aceitos de novo).
 */
export function validarEstrutura(
  d: { unidadeId: unknown; localidadeId: unknown; projetoId: unknown },
  o: { exigirUnidade: boolean; unidadesAtivas: number[]; localidadesAtivas: number[]; projetosAtivos: number[]; atuais?: { unidadeId?: number | null; localidadeId?: number | null; projetoId?: number | null } },
): string | null {
  const u = idOpcional(d.unidadeId), l = idOpcional(d.localidadeId), p = idOpcional(d.projetoId);
  if (Number.isNaN(u) || Number.isNaN(l) || Number.isNaN(p)) return "Unidade, localidade ou projeto inválido.";
  const a = o.atuais ?? {};
  if (u === null && o.exigirUnidade) return "Unidade organizacional é obrigatória.";
  if (u !== null && u !== a.unidadeId && !o.unidadesAtivas.includes(u)) return "Unidade organizacional não encontrada ou inativa.";
  if (l !== null && l !== a.localidadeId && !o.localidadesAtivas.includes(l)) return "Localidade não encontrada ou inativa.";
  if (p !== null && p !== a.projetoId && !o.projetosAtivos.includes(p)) return "Projeto não encontrado ou inativo.";
  return null;
}

/**
 * Filtro por unidade das listas: "" = todas, "sem" = sem unidade, ou o id de
 * uma unidade (vale também para as que estão abaixo dela).
 */
export function correspondeUnidade(filtro: string, unidadeId: number | null | undefined, unidades: Unidade[]): boolean {
  if (!filtro) return true;
  if (filtro === "sem") return unidadeId === null || unidadeId === undefined;
  if (unidadeId === null || unidadeId === undefined) return false;
  return unidadeEDescendentes(Number(filtro), unidades).includes(Number(unidadeId));
}

/**
 * Acha a unidade escrita numa planilha: pela sigla, pelo nome ou pelo caminho
 * ("DTI > GINF > Redes"). Só unidades ativas. Nome repetido em lugares
 * diferentes da árvore pede a sigla ou o caminho.
 */
export function acharUnidadePorTexto(texto: string, unidades: Unidade[]): { id: number } | { erro: string } {
  const sem = (s: unknown) => chaveNome(String(s ?? ""));
  const partes = String(texto ?? "").split(/\s*(?:>|›|\/)\s*/).map((p) => p.trim()).filter(Boolean);
  if (partes.length === 0) return { erro: "Unidade organizacional não informada." };
  const ativas = unidades.filter((u) => u.ativo);
  const bate = (u: Unidade, t: string) => sem(u.nome) === sem(t) || (!!u.sigla && sem(u.sigla) === sem(t));
  let cands = ativas.filter((u) => bate(u, partes[partes.length - 1]));
  // Confere os níveis de cima do caminho, do mais próximo ao mais distante.
  for (let k = partes.length - 2; k >= 0 && cands.length > 1; k--) {
    const subir = partes.length - 1 - k;
    cands = cands.filter((u) => {
      let atual: Unidade | undefined = u;
      for (let i = 0; i < subir && atual; i++) atual = unidades.find((x) => x.id === atual!.pai_id);
      return !!atual && bate(atual, partes[k]);
    });
  }
  if (cands.length === 0) return { erro: `Unidade "${texto}" não encontrada ou inativa.` };
  if (cands.length > 1) return { erro: `Há mais de uma unidade "${partes[partes.length - 1]}": use a sigla ou o caminho (ex.: "Diretoria > Gerência > Área").` };
  return { id: cands[0].id };
}
