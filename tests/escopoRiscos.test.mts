// Testes do escopo de relatórios (B36). Rodar: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { chaveFoto, descreverEscopo, escopoTemFotos, escopoVazio, lerEscopo, queryEscopo, raizPadrao, unidadeDoConsolidado } from "../lib/escopoRiscos.ts";

const q = (s: string) => new URLSearchParams(s);

test("lerEscopo valida e normaliza", () => {
  assert.deepEqual(lerEscopo(q("")), { escopo: { projetoId: null, unidade: null, localidade: null } });
  assert.deepEqual(lerEscopo(q("projetoId=3&unidade=sem&localidade=corp")), { escopo: { projetoId: 3, unidade: "sem", localidade: "corp" } });
  assert.deepEqual(lerEscopo(q("unidade=12&localidade=4")), { escopo: { projetoId: null, unidade: 12, localidade: 4 } });
  assert.match((lerEscopo(q("projetoId=x")) as any).erro, /projetoId/);
  assert.match((lerEscopo(q("unidade=abc")) as any).erro, /unidade/);
  assert.match((lerEscopo(q("localidade=-1")) as any).erro, /localidade/);
});

test("escopo vazio, fotos, query e descrição", () => {
  const e = { projetoId: null, unidade: 5, localidade: "corp" as const };
  assert.equal(escopoVazio({ projetoId: null, unidade: null, localidade: null }), true);
  assert.equal(escopoVazio(e), false);
  assert.equal(escopoTemFotos(e), false);
  assert.equal(escopoTemFotos({ projetoId: 2, unidade: null, localidade: null }), true);
  assert.equal(escopoTemFotos({ projetoId: null, unidade: 7, localidade: null }), true);
  assert.equal(escopoTemFotos({ projetoId: 2, unidade: 7, localidade: null }), false);
  assert.equal(escopoTemFotos({ projetoId: null, unidade: "sem", localidade: null }), false);
  assert.deepEqual(chaveFoto({ projetoId: null, unidade: 7, localidade: null }), { projetoId: 0, unidadeId: 7 });
  assert.equal(queryEscopo(e), "?unidade=5&localidade=corp");
  assert.equal(queryEscopo({ projetoId: null, unidade: null, localidade: null }), "");
  assert.equal(descreverEscopo(e, { unidade: "GG de TI" }), "GG de TI (e unidades abaixo) · Corporativo");
  assert.equal(descreverEscopo({ projetoId: null, unidade: null, localidade: null }, {}), "Todo o portfólio (consolidado)");
});

test("consolidado por unidade: filha da raiz", () => {
  const us = [
    { id: 1, pai_id: null, nivel: "Presidência" },
    { id: 2, pai_id: 1, nivel: "Hiperintendência" },
    { id: 3, pai_id: 2, nivel: "Gerência Geral" },
    { id: 4, pai_id: 3, nivel: "Gerência" },
    { id: 5, pai_id: 1, nivel: "Gerência" },
  ];
  assert.equal(raizPadrao(us), 1);
  assert.equal(unidadeDoConsolidado(4, us, 1), 2);
  assert.equal(unidadeDoConsolidado(5, us, 1), 5);
  assert.equal(unidadeDoConsolidado(1, us, 1), 1);
  assert.equal(unidadeDoConsolidado(4, us, 2), 3);
  assert.equal(unidadeDoConsolidado(null, us, 1), null);
  assert.equal(unidadeDoConsolidado(4, us, null), 1);
  assert.equal(raizPadrao([{ id: 1, pai_id: null, nivel: "Diretoria" }, { id: 2, pai_id: null, nivel: "Diretoria" }]), null);
});
