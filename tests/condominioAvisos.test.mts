// Testes das regras dos avisos do condomínio.
// Rodar: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { avisoVisivel, ehUsuarioDoCondominio, lerAviso } from "../lib/condominioAvisos.ts";

const base = { titulo: "Falta d'água", corpo: "Quinta, das 9h às 14h.", categoria: "Manutenção", assinatura: "Síndico" };

test("aviso válido, com e sem data de exibição", () => {
  const r = lerAviso({ ...base, fixado: true }, "2026-12-01");
  assert.equal(r.ok, true);
  if (r.ok) {
    assert.equal(r.aviso.fixado, true);
    assert.equal(r.aviso.exibirAte, null);
  }
  const r2 = lerAviso({ ...base, exibirAte: "2026-12-04" }, "2026-12-01");
  assert.equal(r2.ok && r2.aviso.exibirAte, "2026-12-04");
});

test("aviso inválido", () => {
  assert.equal(lerAviso({ ...base, titulo: " " }, "2026-12-01").ok, false);
  assert.equal(lerAviso({ ...base, corpo: "" }, "2026-12-01").ok, false);
  assert.equal(lerAviso({ ...base, categoria: "Festa" }, "2026-12-01").ok, false);
  assert.equal(lerAviso({ ...base, assinatura: "Fulano" }, "2026-12-01").ok, false);
  assert.equal(lerAviso({ ...base, exibirAte: "2026-11-30" }, "2026-12-01").ok, false);
  assert.equal(lerAviso({ ...base, exibirAte: "04/12/2026" }, "2026-12-01").ok, false);
});

test("visibilidade no Início", () => {
  assert.equal(avisoVisivel({ arquivado_em: null, exibir_ate: null }, "2026-12-01"), true);
  assert.equal(avisoVisivel({ arquivado_em: null, exibir_ate: "2026-12-01" }, "2026-12-01"), true);
  assert.equal(avisoVisivel({ arquivado_em: null, exibir_ate: "2026-11-30" }, "2026-12-01"), false);
  assert.equal(avisoVisivel({ arquivado_em: "2026-11-20T10:00:00Z", exibir_ate: null }, "2026-12-01"), false);
});

test("só usuários do condomínio recebem e-mail", () => {
  assert.equal(ehUsuarioDoCondominio({ perfilCondominio: "condomino" }), true);
  assert.equal(ehUsuarioDoCondominio({ unidadeCondominio: "Bloco 1, Apto 101" }), true);
  assert.equal(ehUsuarioDoCondominio({ unidadeCondominioId: 5 }), true);
  // Usuário só do sistema de riscos.
  assert.equal(ehUsuarioDoCondominio({ perfilRiscos: "analista_grc" }), false);
  assert.equal(ehUsuarioDoCondominio({}), false);
});
