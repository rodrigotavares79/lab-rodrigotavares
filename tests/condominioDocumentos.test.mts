// Testes das regras dos documentos do condomínio.
// Rodar: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  cabecalhoDownload, lerDocumento, podeVerDocumento, rotuloCategoria, tamanhoLegivel,
  tipoDoArquivo, validarArquivoDocumento, TAMANHO_MAXIMO_DOCUMENTO,
} from "../lib/condominioDocumentos.ts";

const HOJE = "2026-12-01";
const base = { titulo: "Regimento interno", categoria: "regimento", visibilidade: "todos" };

test("documento válido, com e sem data e descrição", () => {
  const r = lerDocumento({ ...base, descricao: "  Versão aprovada em assembleia ", dataDocumento: "2025-03-10" }, HOJE);
  assert.equal(r.ok, true);
  if (r.ok) {
    assert.equal(r.documento.descricao, "Versão aprovada em assembleia");
    assert.equal(r.documento.dataDocumento, "2025-03-10");
  }
  const r2 = lerDocumento({ ...base, descricao: "", dataDocumento: "" }, HOJE);
  assert.equal(r2.ok, true);
  if (r2.ok) {
    assert.equal(r2.documento.descricao, null);
    assert.equal(r2.documento.dataDocumento, null);
  }
});

test("visibilidade padrão é todos os moradores", () => {
  const r = lerDocumento({ titulo: "Ata", categoria: "atas" }, HOJE);
  assert.equal(r.ok && r.documento.visibilidade, "todos");
});

test("recusa título curto, categoria e visibilidade inválidas, data futura ou inválida", () => {
  assert.equal(lerDocumento({ ...base, titulo: "ab" }, HOJE).ok, false);
  assert.equal(lerDocumento({ ...base, titulo: "x".repeat(151) }, HOJE).ok, false);
  assert.equal(lerDocumento({ ...base, categoria: "segredos" }, HOJE).ok, false);
  assert.equal(lerDocumento({ ...base, visibilidade: "publico" }, HOJE).ok, false);
  assert.equal(lerDocumento({ ...base, dataDocumento: "2026-12-02" }, HOJE).ok, false);
  assert.equal(lerDocumento({ ...base, dataDocumento: "10/03/2025" }, HOJE).ok, false);
  assert.equal(lerDocumento({ ...base, descricao: "x".repeat(1001) }, HOJE).ok, false);
});

test("quem vê documento restrito à administração", () => {
  assert.equal(podeVerDocumento("condomino", "todos"), true);
  assert.equal(podeVerDocumento("condomino", "administracao"), false);
  assert.equal(podeVerDocumento("conselheiro", "administracao"), true);
  assert.equal(podeVerDocumento("conselheiro_admin", "administracao"), true);
  assert.equal(podeVerDocumento("sindico", "administracao"), true);
  assert.equal(podeVerDocumento("condomino", "qualquer"), false);
});

test("tipo do arquivo pelo tipo informado ou pela extensão", () => {
  assert.equal(tipoDoArquivo("regimento.pdf", "application/pdf"), "application/pdf");
  assert.equal(tipoDoArquivo("Contrato.DOCX", ""), "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
  assert.equal(tipoDoArquivo("planilha.xlsx", "application/octet-stream"), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  assert.equal(tipoDoArquivo("virus.exe", "application/x-msdownload"), null);
  assert.equal(tipoDoArquivo("pagina.html", "text/html"), null);
});

test("valida tamanho e tipo do arquivo", () => {
  assert.equal(validarArquivoDocumento("a.pdf", "application/pdf", 1000).ok, true);
  assert.equal(validarArquivoDocumento("a.pdf", "application/pdf", TAMANHO_MAXIMO_DOCUMENTO + 1).ok, false);
  assert.equal(validarArquivoDocumento("a.pdf", "application/pdf", 0).ok, false);
  assert.equal(validarArquivoDocumento("a.svg", "image/svg+xml", 100).ok, false);
});

test("cabeçalho de download não quebra com acentos e aspas", () => {
  const c = cabecalhoDownload('Regimento "Interno" 2025.pdf', true);
  assert.match(c, /^attachment; filename="Regimento Interno 2025.pdf"; filename\*=UTF-8''/);
  const c2 = cabecalhoDownload("Convenção do condomínio.pdf", false);
  assert.match(c2, /^inline; filename="Convencao do condominio.pdf"/);
  assert.match(c2, /Conven%C3%A7%C3%A3o/);
  assert.doesNotMatch(cabecalhoDownload("a\r\nSet-Cookie: x.pdf", true), /\r|\n/);
});

test("rótulos e tamanho legível", () => {
  assert.equal(rotuloCategoria("atas"), "Atas de assembleia");
  assert.equal(rotuloCategoria("xyz"), "Outros");
  assert.equal(tamanhoLegivel(500), "500 B");
  assert.equal(tamanhoLegivel(2048), "2 KB");
  assert.equal(tamanhoLegivel(1572864), "1,5 MB");
});
