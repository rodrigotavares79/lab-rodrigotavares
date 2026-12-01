// Ajudantes do Resumo do mês (sem dependências, testados em
// tests/condominioResumo.test.mts).

const FORMATO_MES = /^\d{4}-(0[1-9]|1[0-2])$/;

export function ehMesValido(mes: unknown): mes is string {
  return typeof mes === "string" && FORMATO_MES.test(mes);
}

export function somarMeses(mes: string, n: number): string {
  const [a, m] = mes.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1 + n, 1)).toISOString().slice(0, 7);
}

// Início e fim (exclusivo) do mês no horário de Brasília (UTC-3).
export function limitesDoMes(mes: string): { inicio: string; fim: string } {
  return {
    inicio: new Date(`${mes}-01T00:00:00-03:00`).toISOString(),
    fim: new Date(`${somarMeses(mes, 1)}-01T00:00:00-03:00`).toISOString(),
  };
}

export function rotuloMes(mes: string): string {
  const t = new Date(`${mes}-01T12:00:00Z`).toLocaleDateString("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" });
  return t.charAt(0).toUpperCase() + t.slice(1);
}

export function percentual(parte: number, total: number): number | null {
  if (!total) return null;
  return Math.round((parte / total) * 100);
}

export function formatarDias(dias: number | null): string {
  if (dias === null || !Number.isFinite(dias)) return "—";
  if (dias < 1) {
    const horas = Math.max(1, Math.round(dias * 24));
    return `${horas} ${horas === 1 ? "hora" : "horas"}`;
  }
  const d = Math.round(dias * 10) / 10;
  return `${d.toLocaleString("pt-BR")} ${d === 1 ? "dia" : "dias"}`;
}
