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

test("B33: mãe de qualquer nível acima; Presidência no topo; grau 2 pode ficar no topo", () => {
  assert.equal(validarUnidade({ nome: "Sistemas Acadêmicos", nivel: "Área", paiId: 5 }, U), null);
  assert.equal(validarUnidade({ nome: "Sistemas Acadêmicos", nivel: "Área", paiId: 1 }, U), null);
  assert.match(validarUnidade({ nome: "Contabilidade", nivel: "Gerência", paiId: null }, U) ?? "", /pertence/);
  assert.match(validarUnidade({ nome: "Diretoria Jurídica", nivel: "Diretoria", paiId: 1 }, U) ?? "", /abaixo de: Presidência/);
  assert.equal(validarUnidade({ nome: "Diretoria Jurídica", nivel: "Diretoria", paiId: "" }, U), null);
  assert.match(validarUnidade({ nome: "Gerência Geral X", nivel: "Gerência Geral", paiId: 2 }, U) ?? "", /abaixo de/);
  const comPres = [...U, { id: 9, nome: "Presidência", nivel: "Presidência" as const, pai_id: null, ativo: true }];
  assert.equal(validarUnidade({ nome: "Hiperintendência Y", nivel: "Hiperintendência", paiId: 9 }, comPres), null);
  assert.match(validarUnidade({ nome: "Presidência 2", nivel: "Presidência", paiId: 9 }, comPres) ?? "", /topo/);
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
  assert.match(validarSolicitacaoCadastro({ ...base, cadastro: "unidade", nivel: "Área", paiId: null }, U) ?? "", /pertence/);
  assert.equal(validarSolicitacaoCadastro({ ...base, cadastro: "localidade", tipoLocalidade: "Clube", uf: "MG" }, U), null);
  assert.equal(validarSolicitacaoCadastro({ ...base, cadastro: "projeto" }, U), null);
  assert.match(validarSolicitacaoCadastro({ ...base, cadastro: "pessoa" }, U) ?? "", /inválido/);
});

test("B32: ativoCompativel, idOpcional e validarEstrutura", async () => {
  const { ativoCompativel, idOpcional, validarEstrutura } = await import("../lib/estruturaRegras.ts");
  assert.equal(ativoCompativel(null, 3), true);
  assert.equal(ativoCompativel(2, null), true);
  assert.equal(ativoCompativel(2, 3), false);
  assert.equal(ativoCompativel("2" as any, 2), true);
  assert.equal(idOpcional(""), null);
  assert.ok(Number.isNaN(idOpcional("x")));
  const o = { exigirUnidade: true, unidadesAtivas: [1, 2], localidadesAtivas: [5], projetosAtivos: [9] };
  assert.match(validarEstrutura({ unidadeId: "", localidadeId: "", projetoId: "" }, o)!, /obrigatória/);
  assert.equal(validarEstrutura({ unidadeId: "1", localidadeId: "", projetoId: "" }, o), null);
  assert.match(validarEstrutura({ unidadeId: 3, localidadeId: null, projetoId: null }, o)!, /inativa/);
  assert.equal(validarEstrutura({ unidadeId: 3, localidadeId: 7, projetoId: 8 }, { ...o, atuais: { unidadeId: 3, localidadeId: 7, projetoId: 8 } }), null);
  assert.match(validarEstrutura({ unidadeId: 1, localidadeId: 6, projetoId: null }, o)!, /Localidade/);
  assert.match(validarEstrutura({ unidadeId: 1, localidadeId: null, projetoId: 10 }, o)!, /Projeto/);
  assert.equal(validarEstrutura({ unidadeId: null, localidadeId: null, projetoId: null }, { ...o, exigirUnidade: false }), null);
});

test("B32: correspondeUnidade soma as unidades abaixo", async () => {
  const { correspondeUnidade } = await import("../lib/estruturaRegras.ts");
  const us = [
    { id: 1, nome: "D", nivel: "Diretoria" as const, pai_id: null, ativo: true },
    { id: 2, nome: "G", nivel: "Gerência" as const, pai_id: 1, ativo: true },
    { id: 3, nome: "A", nivel: "Área" as const, pai_id: 2, ativo: true },
    { id: 4, nome: "D2", nivel: "Diretoria" as const, pai_id: null, ativo: true },
  ];
  assert.equal(correspondeUnidade("", null, us), true);
  assert.equal(correspondeUnidade("sem", null, us), true);
  assert.equal(correspondeUnidade("sem", 3, us), false);
  assert.equal(correspondeUnidade("1", 3, us), true);
  assert.equal(correspondeUnidade("4", 3, us), false);
  assert.equal(correspondeUnidade("2", null, us), false);
});

test("B32: acharUnidadePorTexto por sigla, nome e caminho", async () => {
  const { acharUnidadePorTexto } = await import("../lib/estruturaRegras.ts");
  const us = [
    { id: 1, nome: "Diretoria de TI", sigla: "DTI", nivel: "Diretoria" as const, pai_id: null, ativo: true },
    { id: 2, nome: "Gerência de Riscos", sigla: null, nivel: "Gerência" as const, pai_id: 1, ativo: true },
    { id: 3, nome: "Diretoria Financeira", sigla: "DFIN", nivel: "Diretoria" as const, pai_id: null, ativo: true },
    { id: 4, nome: "Gerência de Riscos", sigla: null, nivel: "Gerência" as const, pai_id: 3, ativo: true },
    { id: 5, nome: "Antiga", sigla: null, nivel: "Diretoria" as const, pai_id: null, ativo: false },
  ];
  assert.deepEqual(acharUnidadePorTexto("dti", us), { id: 1 });
  assert.deepEqual(acharUnidadePorTexto("Diretoria Financeira", us), { id: 3 });
  assert.match((acharUnidadePorTexto("Gerencia de Riscos", us) as any).erro, /mais de uma/);
  assert.deepEqual(acharUnidadePorTexto("DFIN > Gerência de Riscos", us), { id: 4 });
  assert.match((acharUnidadePorTexto("Antiga", us) as any).erro, /não encontrada/);
  assert.match((acharUnidadePorTexto("", us) as any).erro, /não informada/);
});
