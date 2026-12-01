// Testes das regras de reserva de áreas comuns.
// Rodar: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  CONFIG_AREA_PADRAO as cfg,
  calcularTaxa,
  cancelamentoSemPenalidade,
  conflitam,
  diaLivre,
  ehDataValida,
  haConflito,
  hojeBrasilia,
  janelaDeReserva,
  ocupacoesDaReserva,
  periodosLivres,
  prazoCancelamentoGratis,
  validarAntecedencia,
  validarConfigArea,
} from "../lib/condominioReservas.ts";

test("datas", () => {
  assert.equal(ehDataValida("2026-12-20"), true);
  assert.equal(ehDataValida("2026-02-30"), false);
  assert.equal(ehDataValida("20/12/2026"), false);
  // 01h de 2/dez em UTC ainda é 1º/dez em Brasília.
  assert.equal(hojeBrasilia(new Date("2026-12-02T01:00:00Z")), "2026-12-01");
  assert.equal(hojeBrasilia(new Date("2026-12-02T04:00:00Z")), "2026-12-02");
});

test("dia inteiro conflita com qualquer período; períodos diferentes convivem", () => {
  assert.equal(conflitam({ data: "2026-12-20", periodo: "Dia inteiro" }, { data: "2026-12-20", periodo: "Noite" }), true);
  assert.equal(conflitam({ data: "2026-12-20", periodo: "Manhã" }, { data: "2026-12-20", periodo: "Noite" }), false);
  assert.equal(conflitam({ data: "2026-12-20", periodo: "Noite" }, { data: "2026-12-20", periodo: "Noite" }), true);
  assert.equal(conflitam({ data: "2026-12-20", periodo: "Dia inteiro" }, { data: "2026-12-21", periodo: "Dia inteiro" }), false);
});

test("preparo ocupa o dia anterior inteiro", () => {
  const ocup = ocupacoesDaReserva({ data: "2026-12-20", periodo: "Noite", preparo: true });
  assert.deepEqual(ocup, [
    { data: "2026-12-20", periodo: "Noite", preparo: false },
    { data: "2026-12-19", periodo: "Dia inteiro", preparo: true },
  ]);
  // Alguém já reservou a manhã do dia 19: o preparo para o dia 20 não cabe.
  const existentes = ocupacoesDaReserva({ data: "2026-12-19", periodo: "Manhã", preparo: false });
  assert.equal(haConflito(ocup, existentes), true);
  assert.equal(haConflito(ocupacoesDaReserva({ data: "2026-12-20", periodo: "Noite", preparo: false }), existentes), false);
  // Na virada do mês.
  assert.equal(ocupacoesDaReserva({ data: "2027-01-01", periodo: "Dia inteiro", preparo: true })[1].data, "2026-12-31");
});

test("períodos livres de um dia", () => {
  const existentes = [{ data: "2026-12-20", periodo: "Tarde" as const, preparo: false }];
  assert.deepEqual(periodosLivres("2026-12-20", existentes, true), ["Manhã", "Noite"]);
  assert.deepEqual(periodosLivres("2026-12-20", existentes, false), []);
  assert.deepEqual(periodosLivres("2026-12-21", existentes, false), ["Dia inteiro"]);
  assert.equal(diaLivre("2026-12-20", existentes), false);
  assert.equal(diaLivre("2026-12-21", existentes), true);
});

test("antecedência de 15 a 90 dias", () => {
  const hoje = "2026-12-01";
  assert.match(validarAntecedencia("2026-12-15", hoje, cfg)!, /15 dias/);
  assert.equal(validarAntecedencia("2026-12-16", hoje, cfg), null);
  assert.equal(validarAntecedencia("2027-03-01", hoje, cfg), null);
  assert.match(validarAntecedencia("2027-03-02", hoje, cfg)!, /90 dias/);
  assert.deepEqual(janelaDeReserva(hoje, cfg), { de: "2026-12-16", ate: "2027-03-01" });
});

test("taxa de 10% do salário mínimo", () => {
  assert.equal(calcularTaxa(1621, 10), 162.1);
  assert.equal(calcularTaxa(1621.5, 7), 113.51);
  assert.equal(calcularTaxa(1621, 0), 0);
});

test("cancelamento sem penalidade até 10 dias corridos antes", () => {
  assert.equal(cancelamentoSemPenalidade("2026-12-20", "2026-12-10", 10), true);
  assert.equal(cancelamentoSemPenalidade("2026-12-20", "2026-12-11", 10), false);
  assert.equal(prazoCancelamentoGratis("2026-12-20", 10), "2026-12-10");
});

test("validação da configuração da área", () => {
  assert.equal(validarConfigArea(cfg), null);
  assert.match(validarConfigArea({ ...cfg, antecedenciaMinDias: 100 })!, /maior que a máxima/);
  assert.match(validarConfigArea({ ...cfg, limiteMesUnidade: 0 })!, /Limite/);
  assert.match(validarConfigArea({ ...cfg, taxaPercentual: -1 })!, /Taxa/);
});
