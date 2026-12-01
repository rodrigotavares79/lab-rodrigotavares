import { validarConfigArea } from "@/lib/condominioReservas";
import { validarNome } from "@/lib/condominioRegras";

// Leitura e validação do formulário de área comum (Configurações).
export type EntradaArea = {
  nome: string;
  regulamento: string | null;
  permitePeriodos: boolean;
  permitePreparo: boolean;
  antecedenciaMinDias: number;
  antecedenciaMaxDias: number;
  limiteMesUnidade: number;
  taxaPercentual: number;
  cancelamentoDias: number;
  ativo: boolean;
};

export function lerEntradaArea(body: Record<string, unknown>): { ok: true; area: EntradaArea } | { ok: false; erro: string } {
  const erroNome = validarNome(body.nome, "Nome da área", 60);
  if (erroNome) return { ok: false, erro: erroNome };
  const erroConfig = validarConfigArea(body);
  if (erroConfig) return { ok: false, erro: erroConfig };
  const regulamento = typeof body.regulamento === "string" && body.regulamento.trim() ? body.regulamento.trim().slice(0, 20000) : null;
  return {
    ok: true,
    area: {
      nome: String(body.nome).trim(),
      regulamento,
      permitePeriodos: body.permitePeriodos === true,
      permitePreparo: body.permitePreparo === true,
      antecedenciaMinDias: Number(body.antecedenciaMinDias),
      antecedenciaMaxDias: Number(body.antecedenciaMaxDias),
      limiteMesUnidade: Number(body.limiteMesUnidade),
      taxaPercentual: Number(body.taxaPercentual),
      cancelamentoDias: Number(body.cancelamentoDias),
      ativo: body.ativo !== false,
    },
  };
}
