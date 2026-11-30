// Testes da unidade organizacional e da localidade (B30).
// Rodar: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  arvoreOrdenada,
  caminhoUnidade,
  podeDesativarUnidade,
  unidadeEDescendentes,
  validarLocalidade,
  validarSolicitacaoCadastro,
  validarUnidade,
  type Unidade,
} from "../lib/estruturaRegras.ts";

const U: Unidade[] = [
  { id: 1, nome: "Diretoria de Tecnologia", sigla: "DTI", nivel: "Diretoria", pai_id: null, ativo: true },
  { id: 2, nome: "Gerência de Infraestrutura", sigla: "GINF", nivel: "Gerência", pai_id: 1, ativo: true },
  { id: 3, nome: "Redes e Telecom", nivel: "Área", pai_id: 2, ativo: true },
  { id: 4, nome: "Datacenter", nivel: "Área", pai_id: 2, ativo: false },
  { id: 5, nome: "Gerência de Sistemas", nivel: "Gerência", pai_id: 1, ativo: true },
  { id: 6, nome: "Diretoria Financeira", nivel: "Diretoria", pai_id: null, ativo: true },
];

test("hierarquia: Gerência sob Diretoria, Área sob Gerência, Diretoria no topo", () => {
  assert.equal(validarUnidade({ nome: "Sistemas Acadêmicos", nivel: "Área", paiId: 5 }, U), null);
  assert.match(validarUnidade({ nome: "Sistemas Acadêmicos", nivel: "Área", paiId: 1 }, U) ?? "", /abaixo de uma Gerência/);
  assert.match(validarUnidade({ nome: "Contabilidade", nivel: "Gerência", paiId: null }, U) ?? "", /Escolha a Diretoria/);
  assert.match(validarUnidade({ nome: "Diretoria Jurídica", nivel: "Diretoria", paiId: 1 }, U) ?? "", /topo/);
  assert.equal(validarUnidade({ nome: "Diretoria Jurídica", nivel: "Diretoria", paiId: "" }, U), null);
  assert.match(validarUnidade({ nome: "X", nivel: "Setor", paiId: null }, U) ?? "", /2 caracteres|nível/);
});

test("nome não repete entre irmãs, mas pode repetir em outro ramo; mãe inativa não recebe filhas", () => {
  assert.match(validarUnidade({ nome: " redes  e telecom ", nivel: "Área", paiId: 2 }, U) ?? "", /Já existe/);
  assert.equal(validarUnidade({ nome: "Redes e Telecom", nivel: "Área", paiId: 5 }, U), null);
  assert.equal(validarUnidade({ id: 3, nome: "Redes e Telecom", nivel: "Área", paiId: 2 }, U), null);
  const comInativa = [...U, { id: 7, nome: "Gerência Extinta", nivel: "Gerência" as const, pai_id: 6, ativo: false }];
  assert.match(validarUnidade({ nome: "Área Nova", nivel: "Área", paiId: 7 }, comInativa) ?? "", /inativa/);
});

test("caminho, descendentes e ordem de árvore", () => {
  assert.equal(caminhoUnidade(3, U), "DTI › GINF › Redes e Telecom");
  assert.equal(caminhoUnidade(null, U), "");
  assert.deepEqual(unidadeEDescendentes(1, U).sort(), [1, 2, 3, 4, 5]);
  assert.deepEqual(unidadeEDescendentes(3, U), [3]);
  assert.deepEqual(arvoreOrdenada(U).map((u) => `${u.profundidade}:${u.id}`), ["0:1", "1:2", "2:4", "2:3", "1:5", "0:6"]);
});

test("desativar só sem unidades ativas abaixo", () => {
  assert.match(podeDesativarUnidade(2, U) ?? "", /Redes e Telecom/);
  assert.equal(podeDesativarUnidade(3, U), null);
});

test("localidade e solicitações de inclusão", () => {
  assert.equal(validarLocalidade({ nome: "Escola de Contagem", tipo: "Escola", cidade: "Contagem", uf: "mg" }), null);
  assert.match(validarLocalidade({ nome: "Escola", tipo: "Fábrica" }) ?? "", /tipo/);
  assert.match(validarLocalidade({ nome: "Sede", tipo: "Sede", uf: "XX" }) ?? "", /UF/);
  const base = { nome: "Gerência de Contabilidade", justificativa: "Riscos fiscais sem dono hoje" };
  assert.equal(validarSolicitacaoCadastro({ ...base, cadastro: "unidade", nivel: "Gerência", paiId: 6 }, U), null);
  assert.match(validarSolicitacaoCadastro({ ...base, cadastro: "unidade", nivel: "Área", paiId: 6 }, U) ?? "", /Gerência a que/);
  assert.equal(validarSolicitacaoCadastro({ ...base, cadastro: "localidade", tipoLocalidade: "Clube", uf: "MG" }, U), null);
  assert.equal(validarSolicitacaoCadastro({ ...base, cadastro: "projeto" }, U), null);
  assert.match(validarSolicitacaoCadastro({ ...base, cadastro: "pessoa" }, U) ?? "", /inválido/);
});
