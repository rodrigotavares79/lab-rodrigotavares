// Testes da matriz SoD (B37). Rodar: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { CONFLITOS_PERMISSAO, REGRAS_SOD, perfisEmConflito } from "../lib/sodRiscos.ts";
import { MATRIZ_PERMISSOES, PERFIS_ATRIBUIVEIS } from "../lib/perfisRiscos.ts";

test("só o Administrador acumula permissões em conflito (com controle compensatório)", () => {
  for (const c of CONFLITOS_PERMISSAO) assert.deepEqual(perfisEmConflito(MATRIZ_PERMISSOES, PERFIS_ATRIBUIVEIS, c.a, c.b), ["administrador"], `${c.a} × ${c.b}`);
});

test("regras SoD completas", () => {
  assert.ok(REGRAS_SOD.length >= 7);
  for (const r of REGRAS_SOD) assert.ok(r.funcaoA && r.funcaoB && r.regra && r.controle);
});
