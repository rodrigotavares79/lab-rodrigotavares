// Testes das regras do módulo de Gestão de Condomínio (versão simplificada).
// Rodar: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  acoesDoMorador,
  calcularPrazo,
  descreverPrazo,
  ehReabertura,
  estaAtrasado,
  exigeJustificativa,
  gerarNomesUnidades,
  moradorPodeMover,
  rotuloUnidade,
  tempoDesde,
  validarLoteUnidades,
  validarPrazos,
} from "../lib/condominioRegras.ts";

const cfg = { prazoUrgenteHoras: 24, prazoNormalDias: 7 };
const inicio = new Date("2026-12-01T10:00:00Z");

test("prazo: urgente em horas, normal em dias, sempre corridos", () => {
  assert.equal(calcularPrazo(inicio, "Urgente", cfg).toISOString(), "2026-12-02T10:00:00.000Z");
  assert.equal(calcularPrazo(inicio, "Normal", cfg).toISOString(), "2026-12-08T10:00:00.000Z");
  // Urgência desconhecida cai no prazo normal.
  assert.equal(calcularPrazo(inicio, null, cfg).toISOString(), "2026-12-08T10:00:00.000Z");
});

test("atrasado só conta para chamado em aberto", () => {
  const depois = new Date("2026-12-10T00:00:00Z");
  assert.equal(estaAtrasado("2026-12-02T10:00:00Z", "Aberto", depois), true);
  assert.equal(estaAtrasado("2026-12-02T10:00:00Z", "Em andamento", depois), true);
  assert.equal(estaAtrasado("2026-12-02T10:00:00Z", "Concluído", depois), false);
  assert.equal(estaAtrasado("2026-12-02T10:00:00Z", "Cancelado", depois), false);
  assert.equal(estaAtrasado(null, "Aberto", depois), false);
  assert.equal(estaAtrasado("2026-12-20T00:00:00Z", "Aberto", depois), false);
});

test("tempo desde a abertura", () => {
  const agora = new Date("2026-12-04T12:00:00Z");
  assert.equal(tempoDesde("2026-12-04T11:30:00Z", agora), "agora há pouco");
  assert.equal(tempoDesde("2026-12-04T11:00:00Z", agora), "há 1 hora");
  assert.equal(tempoDesde("2026-12-04T02:00:00Z", agora), "há 10 horas");
  assert.equal(tempoDesde("2026-12-03T12:00:00Z", agora), "há 1 dia");
  assert.equal(tempoDesde("2026-12-01T10:00:00Z", agora), "há 3 dias");
});

test("descrição do prazo", () => {
  assert.equal(descreverPrazo("Urgente", cfg), "1 dia");
  assert.equal(descreverPrazo("Urgente", { ...cfg, prazoUrgenteHoras: 48 }), "2 dias");
  assert.equal(descreverPrazo("Urgente", { ...cfg, prazoUrgenteHoras: 4 }), "4 horas");
  assert.equal(descreverPrazo("Normal", cfg), "7 dias");
  assert.equal(descreverPrazo("Normal", { ...cfg, prazoNormalDias: 1 }), "1 dia");
});

test("validação dos prazos", () => {
  assert.equal(validarPrazos({ prazoUrgenteHoras: 24, prazoNormalDias: 7 }), null);
  assert.equal(validarPrazos({ prazoUrgenteHoras: "12", prazoNormalDias: "3" }), null);
  assert.match(validarPrazos({ prazoUrgenteHoras: 0, prazoNormalDias: 7 })!, /urgente/);
  assert.match(validarPrazos({ prazoUrgenteHoras: 2.5, prazoNormalDias: 7 })!, /urgente/);
  assert.match(validarPrazos({ prazoUrgenteHoras: 24, prazoNormalDias: 91 })!, /normal/);
});

test("morador conclui ou cancela chamado aberto, e reabre encerrado", () => {
  assert.deepEqual(acoesDoMorador("Aberto").map((a) => a.status), ["Concluído", "Cancelado"]);
  assert.deepEqual(acoesDoMorador("Em andamento").map((a) => a.status), ["Concluído", "Cancelado"]);
  assert.deepEqual(acoesDoMorador("Concluído").map((a) => a.status), ["Aberto"]);
  assert.deepEqual(acoesDoMorador("Cancelado").map((a) => a.status), ["Aberto"]);
  assert.deepEqual(acoesDoMorador("Status antigo"), []);
  assert.equal(moradorPodeMover("Aberto", "Em andamento"), false);
  assert.equal(moradorPodeMover("Concluído", "Cancelado"), false);
  assert.equal(moradorPodeMover("Concluído", "Aberto"), true);
});

test("justificativa obrigatória só para cancelar e reabrir", () => {
  assert.equal(exigeJustificativa("Aberto", "Em andamento"), false);
  assert.equal(exigeJustificativa("Em andamento", "Concluído"), false);
  assert.equal(exigeJustificativa("Aberto", "Cancelado"), true);
  assert.equal(exigeJustificativa("Concluído", "Aberto"), true);
  assert.equal(exigeJustificativa("Cancelado", "Em andamento"), true);
  assert.equal(exigeJustificativa("Cancelado", "Cancelado"), false);
  assert.equal(ehReabertura("Concluído", "Em andamento"), true);
  assert.equal(ehReabertura("Concluído", "Cancelado"), false);
});

test("rótulo da unidade esconde a torre em prédio de uma torre só", () => {
  assert.equal(rotuloUnidade("Bloco 2", "Apto 304", true), "Bloco 2, Apto 304");
  assert.equal(rotuloUnidade("Torre única", "Apto 304", false), "Apto 304");
  assert.equal(rotuloUnidade(null, "Apto 304", true), "Apto 304");
});

test("geração de unidades em lote", () => {
  assert.deepEqual(
    gerarNomesUnidades({ andarInicial: 1, andarFinal: 2, aptosPorAndar: 2, prefixo: "Apto" }),
    ["Apto 101", "Apto 102", "Apto 201", "Apto 202"]
  );
  // Prédio de 15 andares com 1 apartamento por andar.
  const quinze = gerarNomesUnidades({ andarInicial: 1, andarFinal: 15, aptosPorAndar: 1, prefixo: "Apto" });
  assert.equal(quinze.length, 15);
  assert.equal(quinze[0], "Apto 101");
  assert.equal(quinze[14], "Apto 1501");
  // Térreo.
  assert.deepEqual(gerarNomesUnidades({ andarInicial: 0, andarFinal: 0, aptosPorAndar: 2, prefixo: "Loja" }), ["Loja 01", "Loja 02"]);
  // Sem prefixo.
  assert.deepEqual(gerarNomesUnidades({ andarInicial: 3, andarFinal: 3, aptosPorAndar: 1, prefixo: "" }), ["301"]);
});

test("validação do lote de unidades", () => {
  assert.equal(validarLoteUnidades({ andarInicial: 1, andarFinal: 15, aptosPorAndar: 1, prefixo: "Apto" }), null);
  assert.match(validarLoteUnidades({ andarInicial: 5, andarFinal: 1, aptosPorAndar: 1, prefixo: "Apto" })!, /Andares/);
  assert.match(validarLoteUnidades({ andarInicial: 1, andarFinal: 2, aptosPorAndar: 0, prefixo: "Apto" })!, /por andar/);
  assert.match(validarLoteUnidades({ andarInicial: 0, andarFinal: 99, aptosPorAndar: 20, prefixo: "Apto" })!, /500/);
});
