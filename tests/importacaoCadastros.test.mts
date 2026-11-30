import { test } from "node:test";
import assert from "node:assert/strict";
import { mapearLinhas, planejarLista, planejarUnidades, ordemDeGravacao } from "../lib/importacaoCadastros.ts";

test("mapearLinhas aceita cabeçalhos com ou sem acento e aponta coluna faltando", () => {
  const r = mapearLinhas("unidade", [{ "Nível": "Diretoria", " Nome ": " Diretoria  de TI ", "Pertence a": "" }]);
  assert.equal(r.faltando, null);
  assert.deepEqual(r.linhas[0], { nivel: "Diretoria", nome: "Diretoria de TI", pai: "" });
  assert.match(mapearLinhas("localidade", [{ Nome: "Sede" }]).faltando ?? "", /Tipo/);
  assert.match(mapearLinhas("projeto", [{ Titulo: "X" }]).faltando ?? "", /Nome/);
});

test("planejarLista: existente, repetido, inativo, tipo e UF", () => {
  const p = planejarLista(
    "localidade",
    [
      { nome: "Sede FIEMG", tipo: "sede", uf: "mg" },
      { nome: "Escola Contagem", tipo: "Escola", cidade: "Contagem", uf: "MG" },
      { nome: "escola contagem", tipo: "Escola" },
      { nome: "Clube Oásis", tipo: "Clube" },
      { nome: "DC", tipo: "Galpão" },
      { nome: "Escola Uberaba", tipo: "Escola", uf: "XX" },
    ],
    [
      { nome: "Sede FIEMG", ativo: true },
      { nome: "Clube Oasis", ativo: false },
    ],
  );
  assert.deepEqual(p.itens.map((i) => i.situacao), ["existe", "criar", "erro", "erro", "erro", "erro"]);
  assert.equal(p.itens[1].dados.uf, "MG");
  assert.match(p.itens[2].motivo!, /linha 3/);
  assert.match(p.itens[3].motivo!, /inativo/);
  assert.deepEqual([p.criar, p.existentes, p.erros], [1, 1, 4]);
});

test("planejarUnidades resolve mãe no arquivo, em qualquer ordem, por sigla ou caminho", () => {
  const existentes = [
    { id: 1, nome: "Diretoria de Tecnologia", sigla: "DTI", nivel: "Diretoria", pai_id: null, ativo: true },
    { id: 2, nome: "Gerência de Infraestrutura", sigla: null, nivel: "Gerência", pai_id: 1, ativo: true },
  ];
  const p = planejarUnidades(
    [
      { nivel: "Área", nome: "Redes", pai: "DTI > Gerência de Infraestrutura" },
      { nivel: "Área", nome: "Controladoria", pai: "GFIN" },
      { nivel: "Gerência", nome: "Gerência Financeira", sigla: "GFIN", pai: "Diretoria Financeira" },
      { nivel: "Diretoria", nome: "Diretoria Financeira" },
      { nivel: "Gerência", nome: "Gerência de Infraestrutura", pai: "DTI" },
      { nivel: "Área", nome: "Sem mãe", pai: "" },
      { nivel: "Setor", nome: "X" },
    ],
    existentes,
  );
  assert.deepEqual(p.itens.map((i) => i.situacao), ["criar", "criar", "criar", "criar", "existe", "erro", "erro"]);
  assert.deepEqual(p.itens[0].dados.pai, { existente: 2 });
  assert.deepEqual(p.itens[1].dados.pai, { novo: 2 });
  assert.deepEqual(ordemDeGravacao(p), [3, 2, 0, 1]);
});

test("planejarUnidades: mãe ambígua, mãe com erro e e-mail inválido", () => {
  const existentes = [
    { id: 1, nome: "Diretoria A", sigla: "DA", nivel: "Diretoria", pai_id: null, ativo: true },
    { id: 2, nome: "Diretoria B", sigla: "DB", nivel: "Diretoria", pai_id: null, ativo: true },
    { id: 3, nome: "Gerência de Riscos", sigla: null, nivel: "Gerência", pai_id: 1, ativo: true },
    { id: 4, nome: "Gerência de Riscos", sigla: null, nivel: "Gerência", pai_id: 2, ativo: true },
  ];
  const p = planejarUnidades(
    [
      { nivel: "Área", nome: "GRC", pai: "Gerência de Riscos" },
      { nivel: "Área", nome: "GRC", pai: "DB > Gerência de Riscos" },
      { nivel: "Gerência", nome: "G", pai: "Diretoria Z" },
      { nivel: "Gerência", nome: "Gerência Nova", pai: "DA", responsavelEmail: "sem-arroba" },
      { nivel: "Área", nome: "Filha", pai: "Gerência Nova" },
    ],
    existentes,
  );
  assert.deepEqual(p.itens.map((i) => i.situacao), ["erro", "criar", "erro", "erro", "erro"]);
  assert.match(p.itens[0].motivo!, /mais de uma/);
  assert.deepEqual(p.itens[1].dados.pai, { existente: 4 });
  assert.match(p.itens[3].motivo!, /E-mail/);
  assert.match(p.itens[4].motivo!, /não encontrada/);
});
