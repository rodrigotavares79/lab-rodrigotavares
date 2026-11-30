"use client";

// B31 · Importação em lote de unidades, localidades ou projetos.
// O usuário baixa o modelo, preenche no Excel/Google Sheets, envia o CSV
// (ou cola a lista) e vê a prévia linha a linha antes de gravar. Só as linhas
// válidas são gravadas; as que já existem e as com erro ficam de fora.

import { useState } from "react";
import Papa from "papaparse";

type Cadastro = "unidade" | "localidade" | "projeto";
type Item = { linha: number; nome: string; situacao: "criar" | "existe" | "erro"; motivo?: string; dados: Record<string, any> };
type Plano = { itens: Item[]; criar: number; existentes: number; erros: number };

const CONFIG: Record<Cadastro, { titulo: string; modelo: string; colunas: string; plural: string }> = {
  unidade: {
    titulo: "Importar unidades em lote",
    modelo: "/templates/modelo-unidades.csv",
    colunas: "Nível; Nome; Sigla; Pertence a; Responsável; E-mail do responsável",
    plural: "unidades",
  },
  localidade: {
    titulo: "Importar localidades em lote",
    modelo: "/templates/modelo-localidades.csv",
    colunas: "Nome; Tipo; Cidade; UF",
    plural: "localidades",
  },
  projeto: {
    titulo: "Importar projetos em lote",
    modelo: "/templates/modelo-projetos.csv",
    colunas: "Nome; Descrição",
    plural: "projetos",
  },
};

const ROTULO: Record<Item["situacao"], string> = { criar: "Será cadastrado", existe: "Já existe", erro: "Com erro" };
const COR: Record<Item["situacao"], string> = { criar: "#1f7a4d", existe: "#6b7280", erro: "#b42318" };

export default function ImportarCadastroCSV({ cadastro, onImportado }: { cadastro: Cadastro; onImportado?: () => void }) {
  const cfg = CONFIG[cadastro];
  const [aberto, setAberto] = useState(false);
  const [nomeArquivo, setNomeArquivo] = useState("");
  const [colado, setColado] = useState("");
  const [linhas, setLinhas] = useState<Record<string, string>[]>([]);
  const [plano, setPlano] = useState<Plano | null>(null);
  const [gravado, setGravado] = useState(false);
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);

  const limpar = () => {
    setNomeArquivo("");
    setColado("");
    setLinhas([]);
    setPlano(null);
    setGravado(false);
    setErro("");
  };

  async function enviar(dados: Record<string, string>[], simular: boolean) {
    setOcupado(true);
    setErro("");
    try {
      const r = await fetch("/api/importar-cadastros", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cadastro, linhas: dados, simular }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) {
        setErro(j.error || "Não foi possível processar o arquivo.");
        setPlano(null);
        return;
      }
      setPlano(j.plano);
      setGravado(Boolean(j.gravado));
      if (j.gravado) onImportado?.();
    } catch {
      setErro("Falha de conexão. Tente de novo.");
    } finally {
      setOcupado(false);
    }
  }

  function ler(entrada: File | string) {
    setPlano(null);
    setGravado(false);
    setErro("");
    Papa.parse<Record<string, string>>(entrada as any, {
      header: true,
      skipEmptyLines: "greedy",
      delimiter: "",
      transformHeader: (h) => h.replace(/^﻿/, "").trim(),
      complete: (res) => {
        const dados = (res.data || []).filter((l) => Object.values(l).some((v) => String(v ?? "").trim()));
        if (dados.length === 0) {
          setErro("Não encontrei linhas de dados. A primeira linha deve ser o cabeçalho do modelo.");
          setLinhas([]);
          return;
        }
        setLinhas(dados);
        enviar(dados, true);
      },
      error: (e: Error) => setErro(e.message),
    });
  }

  if (!aberto) {
    return (
      <button type="button" className="btn-primary" onClick={() => setAberto(true)} style={{ background: "transparent", color: "inherit", border: "1px solid currentColor" }}>
        Importar lista (CSV)
      </button>
    );
  }

  return (
    <section className="dash-panel" style={{ marginTop: "1rem" }}>
      <div className="dash-panel-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "1rem" }}>
        <h2 style={{ margin: 0, fontSize: "1rem" }}>{cfg.titulo}</h2>
        <button type="button" className="text-muted" style={{ background: "none", border: 0, cursor: "pointer" }} onClick={() => { limpar(); setAberto(false); }}>
          Fechar
        </button>
      </div>
      <div className="dash-panel-body">
        <p className="text-muted" style={{ fontSize: "0.88rem", maxWidth: "44rem", marginTop: 0 }}>
          Baixe o modelo, preencha no Excel ou no Google Sheets e envie o arquivo (.csv). Colunas: <strong>{cfg.colunas}</strong>.
          {cadastro === "unidade" && (
            <> Em “Pertence a”, informe a unidade-mãe pelo nome, pela sigla ou pelo caminho (ex.: “Jurídica &gt; Gerência Executiva Empresarial”); ela pode estar no próprio arquivo e precisa ser de nível acima. Níveis: Presidência, Hiperintendência, Superintendência, Diretoria, Gerência Geral, Gerência Executiva, Gerência e Área. A Presidência fica com “Pertence a” vazio.</>
          )}{" "}
          Você verá a prévia antes de gravar; linhas que já existem ou com erro não são cadastradas.
        </p>

        <div style={{ display: "flex", flexWrap: "wrap", gap: "1rem", alignItems: "flex-end" }}>
          <a href={cfg.modelo} download className="btn-primary" style={{ textDecoration: "none" }}>
            Baixar modelo CSV
          </a>
          <div className="form-field" style={{ margin: 0 }}>
            <label htmlFor={`arq-${cadastro}`}>Arquivo (.csv)</label>
            <input
              id={`arq-${cadastro}`}
              type="file"
              accept=".csv,text/csv,.txt"
              disabled={ocupado}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                setNomeArquivo(f.name);
                ler(f);
                e.target.value = "";
              }}
            />
          </div>
        </div>

        <details style={{ marginTop: "0.75rem" }}>
          <summary style={{ cursor: "pointer", fontSize: "0.88rem" }}>Ou cole a lista (copiada da planilha, com o cabeçalho)</summary>
          <textarea
            rows={6}
            value={colado}
            onChange={(e) => setColado(e.target.value)}
            placeholder={cfg.colunas.replace(/; /g, "\t")}
            style={{ width: "100%", fontFamily: "monospace", fontSize: "0.85rem", marginTop: "0.5rem" }}
          />
          <button type="button" className="btn-primary" disabled={ocupado || !colado.trim()} onClick={() => { setNomeArquivo("lista colada"); ler(colado); }}>
            Ver prévia
          </button>
        </details>

        {nomeArquivo && <p className="field-helper">Origem: {nomeArquivo} · {linhas.length} linha(s) lida(s)</p>}
        {ocupado && <p className="text-muted">Processando…</p>}
        {erro && <div className="error-banner" style={{ marginTop: "0.75rem" }}>{erro}</div>}

        {plano && (
          <>
            <p style={{ fontWeight: 600, marginTop: "1rem" }}>
              {gravado
                ? `Importação concluída: ${plano.criar} ${cfg.plural} cadastrada(s), ${plano.existentes} já existia(m), ${plano.erros} com erro.`
                : `Prévia: ${plano.criar} para cadastrar, ${plano.existentes} já existe(m), ${plano.erros} com erro.`}
            </p>
            <div style={{ maxHeight: "22rem", overflow: "auto" }}>
              <table className="dash-table">
                <thead>
                  <tr>
                    <th>Linha</th>
                    <th>Nome</th>
                    {cadastro === "unidade" && <th>Nível</th>}
                    {cadastro === "localidade" && <th>Tipo</th>}
                    <th>Situação</th>
                    <th>Observação</th>
                  </tr>
                </thead>
                <tbody>
                  {plano.itens.map((it) => (
                    <tr key={it.linha}>
                      <td>{it.linha}</td>
                      <td>{it.nome || "—"}</td>
                      {cadastro === "unidade" && <td>{it.dados?.nivel ?? "—"}</td>}
                      {cadastro === "localidade" && <td>{it.dados?.tipo ?? "—"}</td>}
                      <td style={{ color: COR[it.situacao], fontWeight: 600, whiteSpace: "nowrap" }}>
                        {gravado && it.situacao === "criar" ? "Cadastrado" : ROTULO[it.situacao]}
                      </td>
                      <td className="text-muted">{it.motivo ?? ""}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div style={{ display: "flex", gap: "0.75rem", marginTop: "1rem", flexWrap: "wrap" }}>
              {!gravado && (
                <button type="button" className="btn-primary" disabled={ocupado || plano.criar === 0} onClick={() => enviar(linhas, false)}>
                  {plano.criar === 0 ? "Nada para cadastrar" : `Cadastrar ${plano.criar} ${cfg.plural}`}
                </button>
              )}
              <button type="button" className="btn-primary" style={{ background: "transparent", color: "inherit", border: "1px solid currentColor" }} onClick={limpar}>
                {gravado ? "Importar outro arquivo" : "Cancelar"}
              </button>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
