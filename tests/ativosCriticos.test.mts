import { test } from "node:test";
import assert from "node:assert/strict";
import { validarAtivo, custoOuNull, ativoTemCusto, podeTrocarAtivo, tipoAtivoValido } from "../lib/ativosCriticos.ts";

test("custoOuNull aceita número, formato brasileiro e vazio", () => {
  assert.equal(custoOuNull(""), null);
  assert.equal(custoOuNull(null), null);
  assert.equal(custoOuNull(1500), 1500);
  assert.equal(custoOuNull("1.234,56"), 1234.56);
  assert.equal(custoOuNull("250.5"), 250.5);
  assert.equal(custoOuNull("-3"), "invalido");
  assert.equal(custoOuNull("abc"), "invalido");
});

test("validarAtivo exige nome e tipo (B34: sem área em texto livre)", () => {
  assert.match((validarAtivo({ nome: "x", tipo: "Sistema" }) as any).erro, /nome/);
  assert.match((validarAtivo({ nome: "ERP", tipo: "Planilha" }) as any).erro, /Tipo/);
});

test("validarAtivo exige os dois custos ou nenhum", () => {
  assert.match(
    (validarAtivo({ nome: "ERP", tipo: "Sistema", custoIndisponibilidadeHora: "100" }) as any).erro,
    /dois custos/
  );
  const ok = validarAtivo({ nome: " Folha  de pagamento ", tipo: "Processo" }) as any;
  assert.deepEqual(ok.ativo, {
    nome: "Folha de pagamento",
    tipo: "Processo",
    descricao: null,
    custoIndisponibilidadeHora: null,
    custoRestauracaoHoraHomem: null,
  });
  const comCusto = validarAtivo({
    nome: "ERP",
    tipo: "Sistema",
    custoIndisponibilidadeHora: "1.000,00",
    custoRestauracaoHoraHomem: 80,
  }) as any;
  assert.equal(comCusto.ativo.custoIndisponibilidadeHora, 1000);
});

test("ativoTemCusto e tipoAtivoValido", () => {
  assert.equal(ativoTemCusto({ custo_indisponibilidade_hora: "100", custo_restauracao_hora_homem: "0" }), true);
  assert.equal(ativoTemCusto({ custo_indisponibilidade_hora: null, custo_restauracao_hora_homem: "10" }), false);
  assert.equal(tipoAtivoValido("Dados"), true);
  assert.equal(tipoAtivoValido("dados"), false);
});

test("podeTrocarAtivo só sem estimativa financeira", () => {
  assert.equal(podeTrocarAtivo({ impacto_critico_total: null, impacto_alto_total: null }), true);
  assert.equal(podeTrocarAtivo({ impacto_critico_total: "0", impacto_alto_total: 0 }), true);
  assert.equal(podeTrocarAtivo({ impacto_critico_total: "15000.00", impacto_alto_total: null }), false);
});

test("B35: tipos de ativo cadastráveis", async () => {
  const { validarTipoAtivo } = await import("../lib/ativosCriticos.ts");
  const existentes = [{ id: 1, nome: "Sistema" }, { id: 2, nome: "Infraestrutura" }];
  assert.deepEqual(validarTipoAtivo({ nome: "  Base  de dados ", descricao: " " }, existentes), { nome: "Base de dados", descricao: null });
  assert.match((validarTipoAtivo({ nome: "sistema" }, existentes) as any).erro, /Já existe/);
  assert.match((validarTipoAtivo({ nome: "infraestrutura " }, existentes) as any).erro, /Já existe/);
  assert.deepEqual(validarTipoAtivo({ id: 1, nome: "Sistema" }, existentes), { nome: "Sistema", descricao: null });
  assert.match((validarTipoAtivo({ nome: "X" }, existentes) as any).erro, /2 caracteres/);
  assert.match((validarTipoAtivo({ nome: "a".repeat(61) }, existentes) as any).erro, /60/);
  assert.equal(tipoAtivoValido("Equipamento", ["Equipamento"]), true);
  assert.match((validarAtivo({ nome: "ERP", tipo: "Sistema" }, ["Equipamento"]) as any).erro, /Equipamento/);
});
