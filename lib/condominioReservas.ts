// Regras da reserva de áreas comuns (salão de festas, churrasqueira...).
//
// Funções puras, testadas em tests/condominioReservas.test.mts.
//
// - A reserva vale na hora (sem aprovação).
// - Dia inteiro ou um período (Manhã, Tarde, Noite), se a área permitir.
// - Opcionalmente, o dia anterior inteiro para preparar o ambiente, se a
//   área permitir e o dia estiver livre. Não conta como reserva extra nem
//   gera taxa.
// - Antecedência mínima e máxima, em dias corridos.
// - Limite de reservas por unidade no mês (mês da data do evento).
// - Taxa: percentual do salário mínimo, calculada no momento da reserva e
//   cobrada no boleto do condomínio.
// - Cancelamento sem penalidade até N dias antes; depois disso a reserva é
//   cancelada, mas a taxa continua a cobrar (o síndico pode dispensar).
//
// Datas são sempre "AAAA-MM-DD" no fuso de Brasília.

export const PERIODOS = ["Dia inteiro", "Manhã", "Tarde", "Noite"] as const;
export type Periodo = (typeof PERIODOS)[number];
export const PERIODOS_PARCIAIS: Periodo[] = ["Manhã", "Tarde", "Noite"];

export type ConfigArea = {
  permitePeriodos: boolean;
  permitePreparo: boolean;
  antecedenciaMinDias: number;
  antecedenciaMaxDias: number;
  limiteMesUnidade: number;
  taxaPercentual: number;
  cancelamentoDias: number;
};

export const CONFIG_AREA_PADRAO: ConfigArea = {
  permitePeriodos: true,
  permitePreparo: true,
  antecedenciaMinDias: 15,
  antecedenciaMaxDias: 90,
  limiteMesUnidade: 2,
  taxaPercentual: 10,
  cancelamentoDias: 10,
};

export type Ocupacao = { data: string; periodo: Periodo; preparo: boolean };

const MS_DIA = 24 * 60 * 60 * 1000;
const FORMATO_DATA = /^\d{4}-\d{2}-\d{2}$/;

export function ehPeriodo(v: unknown): v is Periodo {
  return typeof v === "string" && (PERIODOS as readonly string[]).includes(v);
}

export function ehDataValida(data: unknown): data is string {
  if (typeof data !== "string" || !FORMATO_DATA.test(data)) return false;
  const d = new Date(`${data}T00:00:00Z`);
  return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === data;
}

export function somarDias(data: string, dias: number): string {
  return new Date(new Date(`${data}T00:00:00Z`).getTime() + dias * MS_DIA).toISOString().slice(0, 10);
}

export function diasEntre(de: string, ate: string): number {
  return Math.round((new Date(`${ate}T00:00:00Z`).getTime() - new Date(`${de}T00:00:00Z`).getTime()) / MS_DIA);
}

// Data de hoje no fuso de Brasília (UTC-3, sem horário de verão).
export function hojeBrasilia(agora: Date = new Date()): string {
  return new Date(agora.getTime() - 3 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export function mesDe(data: string): string {
  return data.slice(0, 7);
}

export function formatarData(data: string): string {
  const [a, m, d] = data.split("-");
  return `${d}/${m}/${a}`;
}

// --- Ocupação e conflitos ---

// O que uma reserva ocupa: o próprio dia (no período escolhido) e, com
// preparo, o dia anterior inteiro.
export function ocupacoesDaReserva(r: { data: string; periodo: Periodo; preparo: boolean }): Ocupacao[] {
  const lista: Ocupacao[] = [{ data: r.data, periodo: r.periodo, preparo: false }];
  if (r.preparo) lista.push({ data: somarDias(r.data, -1), periodo: "Dia inteiro", preparo: true });
  return lista;
}

export function conflitam(a: { data: string; periodo: Periodo }, b: { data: string; periodo: Periodo }): boolean {
  if (a.data !== b.data) return false;
  return a.periodo === "Dia inteiro" || b.periodo === "Dia inteiro" || a.periodo === b.periodo;
}

export function haConflito(nova: Ocupacao[], existentes: Ocupacao[]): boolean {
  return nova.some((n) => existentes.some((e) => conflitam(n, e)));
}

// Períodos que ainda podem ser reservados num dia.
export function periodosLivres(data: string, existentes: Ocupacao[], permitePeriodos: boolean): Periodo[] {
  const candidatos: Periodo[] = permitePeriodos ? [...PERIODOS] : ["Dia inteiro"];
  return candidatos.filter((p) => !haConflito([{ data, periodo: p, preparo: false }], existentes));
}

export function diaLivre(data: string, existentes: Ocupacao[]): boolean {
  return !existentes.some((e) => e.data === data);
}

// --- Validações ---

export function validarAntecedencia(data: string, hoje: string, cfg: ConfigArea): string | null {
  const dias = diasEntre(hoje, data);
  if (dias < cfg.antecedenciaMinDias) {
    return `A reserva precisa ser feita com pelo menos ${cfg.antecedenciaMinDias} dias de antecedência (a partir de ${formatarData(somarDias(hoje, cfg.antecedenciaMinDias))}).`;
  }
  if (dias > cfg.antecedenciaMaxDias) {
    return `Só é possível reservar com até ${cfg.antecedenciaMaxDias} dias de antecedência (até ${formatarData(somarDias(hoje, cfg.antecedenciaMaxDias))}).`;
  }
  return null;
}

export function janelaDeReserva(hoje: string, cfg: ConfigArea): { de: string; ate: string } {
  return { de: somarDias(hoje, cfg.antecedenciaMinDias), ate: somarDias(hoje, cfg.antecedenciaMaxDias) };
}

export function validarConfigArea(c: Partial<Record<keyof ConfigArea, unknown>>): string | null {
  const inteiro = (v: unknown, min: number, max: number) => Number.isInteger(Number(v)) && Number(v) >= min && Number(v) <= max;
  if (!inteiro(c.antecedenciaMinDias, 0, 365)) return "Antecedência mínima: de 0 a 365 dias.";
  if (!inteiro(c.antecedenciaMaxDias, 1, 730)) return "Antecedência máxima: de 1 a 730 dias.";
  if (Number(c.antecedenciaMinDias) > Number(c.antecedenciaMaxDias)) return "A antecedência mínima não pode ser maior que a máxima.";
  if (!inteiro(c.limiteMesUnidade, 1, 31)) return "Limite por unidade no mês: de 1 a 31 reservas.";
  const taxa = Number(c.taxaPercentual);
  if (!Number.isFinite(taxa) || taxa < 0 || taxa > 1000) return "Taxa: informe um percentual de 0 a 1000.";
  if (!inteiro(c.cancelamentoDias, 0, 365)) return "Cancelamento sem penalidade: de 0 a 365 dias.";
  return null;
}

// --- Taxa e cancelamento ---

export function calcularTaxa(salarioMinimo: number, percentual: number): number {
  return Math.round(salarioMinimo * percentual) / 100;
}

export function formatarReais(valor: number): string {
  return valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

// Cancelar até N dias antes da data do evento (inclusive) não gera cobrança.
export function cancelamentoSemPenalidade(data: string, hoje: string, cancelamentoDias: number): boolean {
  return diasEntre(hoje, data) >= cancelamentoDias;
}

export function prazoCancelamentoGratis(data: string, cancelamentoDias: number): string {
  return somarDias(data, -cancelamentoDias);
}
