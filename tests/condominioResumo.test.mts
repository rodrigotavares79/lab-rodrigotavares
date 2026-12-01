// Testes dos ajudantes do Resumo do mês.
// Rodar: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { ehMesValido, formatarDias, limitesDoMes, percentual, rotuloMes, somarMeses } from "../lib/condominioResumo.ts";

test("meses", () => {
  assert.equal(ehMesValido("2026-12"), true);
  assert.equal(ehMesValido("2026-13"), false);
  assert.equal(ehMesValido("dez/2026"), false);
  assert.equal(somarMeses("2026-12", 1), "2027-01");
  assert.equal(somarMeses("2026-01", -1), "2025-12");
  assert.equal(rotuloMes("2026-12"), "Dezembro de 2026");
});

test("limites do mês no horário de Brasília", () => {
  assert.deepEqual(limitesDoMes("2026-12"), { inicio: "2026-12-01T03:00:00.000Z", fim: "2027-01-01T03:00:00.000Z" });
});

test("percentual e tempo", () => {
  assert.equal(percentual(3, 4), 75);
  assert.equal(percentual(1, 0), null);
  assert.equal(formatarDias(null), "—");
  assert.equal(formatarDias(0.25), "6 horas");
  assert.equal(formatarDias(1), "1 dia");
  assert.equal(formatarDias(2.46), "2,5 dias");
});
