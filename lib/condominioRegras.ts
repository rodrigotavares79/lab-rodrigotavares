// Regras do módulo de Gestão de Condomínio (versão simplificada, dez/2026).
//
// Funções puras — sem banco, sem Clerk — para poderem ser testadas em
// tests/condominioRegras.test.mts e usadas tanto nas rotas de API quanto nas
// telas.
//
// - 4 status: Aberto → Em andamento → Concluído, ou Cancelado.
//   "Reabrir" é voltar um chamado encerrado para Aberto.
// - 2 urgências: Urgente e Normal, escolhidas por quem abre (o síndico pode
//   ajustar depois).
// - Prazo simples, em tempo corrido: urgente em horas, normal em dias. Os
//   dois números ficam nas Configurações de cada condomínio.

export const STATUS_CHAMADO = ["Aberto", "Em andamento", "Concluído", "Cancelado"] as const;
export type StatusChamado = (typeof STATUS_CHAMADO)[number];

export const STATUS_ENCERRADOS: readonly string[] = ["Concluído", "Cancelado"];

export const URGENCIAS = ["Urgente", "Normal"] as const;
export type Urgencia = (typeof URGENCIAS)[number];

export const PRAZOS_PADRAO = { prazoUrgenteHoras: 24, prazoNormalDias: 7 };
export const LIMITES_PRAZO = {
  urgenteHoras: { min: 1, max: 720 },
  normalDias: { min: 1, max: 90 },
};

export const CATEGORIAS_PADRAO = [
  "Manutenção",
  "Limpeza",
  "Portaria e Segurança",
  "Convivência e Barulho",
  "Administrativo",
  "Outros",
];

export type ConfigPrazos = { prazoUrgenteHoras: number; prazoNormalDias: number };

const MS_HORA = 60 * 60 * 1000;
const MS_DIA = 24 * MS_HORA;

export function ehStatusValido(status: unknown): status is StatusChamado {
  return typeof status === "string" && (STATUS_CHAMADO as readonly string[]).includes(status);
}

export function ehUrgenciaValida(urgencia: unknown): urgencia is Urgencia {
  return typeof urgencia === "string" && (URGENCIAS as readonly string[]).includes(urgencia);
}

export function estaEncerrado(status: string | null | undefined): boolean {
  return !!status && STATUS_ENCERRADOS.includes(status);
}

// --- Prazo ---

export function calcularPrazo(inicio: Date, urgencia: string | null | undefined, cfg: ConfigPrazos): Date {
  const ms = urgencia === "Urgente" ? cfg.prazoUrgenteHoras * MS_HORA : cfg.prazoNormalDias * MS_DIA;
  return new Date(inicio.getTime() + ms);
}

export function estaAtrasado(prazo: string | Date | null | undefined, status: string, agora: Date = new Date()): boolean {
  if (!prazo || estaEncerrado(status)) return false;
  return new Date(prazo).getTime() < agora.getTime();
}

// "há 3 dias", "há 5 horas", "agora há pouco".
export function tempoDesde(desde: string | Date, agora: Date = new Date()): string {
  const ms = Math.max(0, agora.getTime() - new Date(desde).getTime());
  const dias = Math.floor(ms / MS_DIA);
  if (dias >= 1) return `há ${dias} ${dias === 1 ? "dia" : "dias"}`;
  const horas = Math.floor(ms / MS_HORA);
  if (horas >= 1) return `há ${horas} ${horas === 1 ? "hora" : "horas"}`;
  return "agora há pouco";
}

// Texto de prazo para mostrar nas Configurações e na abertura do chamado.
export function descreverPrazo(urgencia: Urgencia, cfg: ConfigPrazos): string {
  if (urgencia === "Urgente") {
    const h = cfg.prazoUrgenteHoras;
    return h % 24 === 0 && h >= 24 ? `${h / 24} ${h === 24 ? "dia" : "dias"}` : `${h} ${h === 1 ? "hora" : "horas"}`;
  }
  const d = cfg.prazoNormalDias;
  return `${d} ${d === 1 ? "dia" : "dias"}`;
}

export function validarPrazos(entrada: { prazoUrgenteHoras: unknown; prazoNormalDias: unknown }): string | null {
  const h = Number(entrada.prazoUrgenteHoras);
  const d = Number(entrada.prazoNormalDias);
  const { urgenteHoras, normalDias } = LIMITES_PRAZO;
  if (!Number.isInteger(h) || h < urgenteHoras.min || h > urgenteHoras.max) {
    return `Prazo de urgente: informe um número inteiro de horas entre ${urgenteHoras.min} e ${urgenteHoras.max}.`;
  }
  if (!Number.isInteger(d) || d < normalDias.min || d > normalDias.max) {
    return `Prazo normal: informe um número inteiro de dias entre ${normalDias.min} e ${normalDias.max}.`;
  }
  return null;
}

// --- Movimentação ---

export type AcaoMorador = { status: StatusChamado; rotulo: string; dica: string };

// O que quem abriu o chamado pode fazer com ele. Síndico e conselheiro
// movimentam livremente entre os 4 status.
export function acoesDoMorador(statusAtual: string): AcaoMorador[] {
  if (estaEncerrado(statusAtual)) {
    return [{ status: "Aberto", rotulo: "Reabrir chamado", dica: "O problema voltou ou não foi resolvido. O prazo recomeça a contar." }];
  }
  if (ehStatusValido(statusAtual)) {
    return [
      { status: "Concluído", rotulo: "Confirmar que foi resolvido", dica: "O problema foi solucionado." },
      { status: "Cancelado", rotulo: "Cancelar chamado", dica: "O chamado não é mais necessário." },
    ];
  }
  return [];
}

export function moradorPodeMover(de: string, para: string): boolean {
  return acoesDoMorador(de).some((a) => a.status === para);
}

// Reabertura: chamado encerrado voltando a ficar em aberto.
export function ehReabertura(de: string, para: string): boolean {
  return estaEncerrado(de) && !estaEncerrado(para);
}

// Justificativa só é obrigatória para cancelar e para reabrir — as
// mudanças que mais geram dúvida depois. Nos demais casos é opcional.
export function exigeJustificativa(de: string, para: string): boolean {
  if (de === para) return false;
  return para === "Cancelado" || ehReabertura(de, para);
}

// Ordem de "precisa de atenção" para listas.
export const ORDEM_STATUS: Record<string, number> = { Aberto: 0, "Em andamento": 1, Concluído: 2, Cancelado: 3 };
export const ORDEM_URGENCIA: Record<string, number> = { Urgente: 0, Normal: 1 };

// --- Torres e unidades ---

// Num prédio de uma torre só, a torre não aparece: "Apto 101". Com várias
// torres: "Torre A, Apto 101".
export function rotuloUnidade(torre: string | null | undefined, unidade: string, variasTorres: boolean): string {
  return variasTorres && torre ? `${torre}, ${unidade}` : unidade;
}

export function validarNome(nome: unknown, campo: string, max = 60): string | null {
  if (typeof nome !== "string" || !nome.trim()) return `${campo}: informe um nome.`;
  if (nome.trim().length > max) return `${campo}: use no máximo ${max} caracteres.`;
  return null;
}

export type LoteUnidades = {
  andarInicial: number;
  andarFinal: number;
  aptosPorAndar: number;
  prefixo: string;
};

export const LIMITE_LOTE_UNIDADES = 500;

export function validarLoteUnidades(lote: Partial<Record<keyof LoteUnidades, unknown>>): string | null {
  const ini = Number(lote.andarInicial);
  const fim = Number(lote.andarFinal);
  const aptos = Number(lote.aptosPorAndar);
  if (!Number.isInteger(ini) || !Number.isInteger(fim) || ini < 0 || fim > 99 || ini > fim) {
    return "Andares: informe o andar inicial e o final (de 0 a 99, o inicial menor ou igual ao final).";
  }
  if (!Number.isInteger(aptos) || aptos < 1 || aptos > 20) {
    return "Apartamentos por andar: informe um número de 1 a 20.";
  }
  if ((fim - ini + 1) * aptos > LIMITE_LOTE_UNIDADES) {
    return `Isso geraria mais de ${LIMITE_LOTE_UNIDADES} unidades de uma vez. Divida em partes menores.`;
  }
  const erroPrefixo = validarNome(lote.prefixo ?? "Apto", "Prefixo", 20);
  return erroPrefixo;
}

// Numeração usual de prédio: andar × 100 + posição. 1º andar com 4 aptos:
// 101, 102, 103, 104. Térreo (andar 0): 01, 02...
export function gerarNomesUnidades(lote: LoteUnidades): string[] {
  const prefixo = lote.prefixo.trim();
  const nomes: string[] = [];
  for (let andar = lote.andarInicial; andar <= lote.andarFinal; andar++) {
    for (let n = 1; n <= lote.aptosPorAndar; n++) {
      const numero = andar === 0 ? String(n).padStart(2, "0") : String(andar * 100 + n);
      nomes.push(prefixo ? `${prefixo} ${numero}` : numero);
    }
  }
  return nomes;
}
