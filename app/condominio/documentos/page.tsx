"use client";

import { useEffect, useMemo, useState, FormEvent } from "react";
import Footer from "@/components/Footer";
import cs from "../condominio.module.css";
import {
  CATEGORIAS_DOCUMENTO, EXTENSOES_ACEITAS, TAMANHO_MAXIMO_DOCUMENTO, VISIBILIDADES_DOCUMENTO,
  rotuloCategoria, rotuloTipo, tamanhoLegivel,
} from "@/lib/condominioDocumentos";
import { formatarData } from "@/lib/condominioReservas";

type Documento = {
  id: number; titulo: string; categoria: string; descricao: string | null; visibilidade: string;
  data_documento: string | null; nome_arquivo: string; tipo_arquivo: string; tamanho_bytes: number;
  arquivado_em: string | null; criado_em: string; criado_por_nome: string | null; atualizado_em: string | null;
};
type Campos = { titulo: string; categoria: string; visibilidade: string; descricao: string; dataDocumento: string };

const VAZIO: Campos = { titulo: "", categoria: "regimento", visibilidade: "todos", descricao: "", dataDocumento: "" };

function Erro({ texto }: { texto: string | null }) {
  if (!texto) return null;
  return (
    <div className="error-banner" style={{ marginTop: "0.75rem" }}>
      <span className="success-icon error-icon">!</span><span className="success-text">{texto}</span>
    </div>
  );
}

function CamposDocumento({ f, muda, sufixo }: { f: Campos; muda: <K extends keyof Campos>(k: K, v: Campos[K]) => void; sufixo: string }) {
  return (
    <>
      <div className="form-field form-field-wide">
        <label htmlFor={`titulo-${sufixo}`}>Título</label>
        <input id={`titulo-${sufixo}`} value={f.titulo} onChange={(e) => muda("titulo", e.target.value)} maxLength={150} required
          placeholder="Ex.: Regimento interno (revisão 2025)" />
      </div>
      <div className="form-field">
        <label htmlFor={`categoria-${sufixo}`}>Categoria</label>
        <select id={`categoria-${sufixo}`} value={f.categoria} onChange={(e) => muda("categoria", e.target.value)}>
          {CATEGORIAS_DOCUMENTO.map((c) => <option key={c.valor} value={c.valor}>{c.rotulo}</option>)}
        </select>
      </div>
      <div className="form-field">
        <label htmlFor={`visibilidade-${sufixo}`}>Quem pode ver</label>
        <select id={`visibilidade-${sufixo}`} value={f.visibilidade} onChange={(e) => muda("visibilidade", e.target.value)}>
          {VISIBILIDADES_DOCUMENTO.map((v) => <option key={v.valor} value={v.valor}>{v.rotulo}</option>)}
        </select>
        <p className="field-helper">“Só a administração”: síndico e conselheiros.</p>
      </div>
      <div className="form-field">
        <label htmlFor={`data-${sufixo}`}>Data do documento (opcional)</label>
        <input id={`data-${sufixo}`} type="date" value={f.dataDocumento} onChange={(e) => muda("dataDocumento", e.target.value)} />
        <p className="field-helper">Data da assembleia, da assinatura ou da aprovação.</p>
      </div>
      <div className="form-field form-field-wide">
        <label htmlFor={`descricao-${sufixo}`}>Descrição (opcional)</label>
        <textarea id={`descricao-${sufixo}`} rows={2} value={f.descricao} onChange={(e) => muda("descricao", e.target.value)} maxLength={1000} />
      </div>
    </>
  );
}

function FormNovo({ onEnviado, onCancelar }: { onEnviado: () => void; onCancelar: () => void }) {
  const [f, setF] = useState<Campos>(VAZIO);
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const muda = <K extends keyof Campos>(k: K, v: Campos[K]) => setF((x) => ({ ...x, [k]: v }));

  function escolher(a: File | null) {
    setErro(null);
    setArquivo(a);
    if (a && a.size > TAMANHO_MAXIMO_DOCUMENTO) setErro("Arquivo muito grande — o limite é 4 MB.");
    // Sugere o título a partir do nome do arquivo, se ainda estiver vazio.
    if (a && !f.titulo) muda("titulo", a.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").slice(0, 150));
  }

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (!arquivo) { setErro("Selecione o arquivo."); return; }
    setEnviando(true);
    setErro(null);
    try {
      const dados = new FormData();
      dados.append("arquivo", arquivo);
      for (const [k, v] of Object.entries(f)) dados.append(k, v);
      const res = await fetch("/api/condominio-documentos", { method: "POST", body: dados });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || (res.status === 413 ? "Arquivo muito grande — o limite é 4 MB." : "Não foi possível enviar."));
      onEnviado();
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Erro ao enviar.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form className="risk-form" onSubmit={enviar}>
      <fieldset className="form-section">
        <legend>Novo documento</legend>
        <div className="form-grid">
          <div className="form-field form-field-wide">
            <label htmlFor="arquivo-novo">Arquivo</label>
            <input id="arquivo-novo" type="file" accept={EXTENSOES_ACEITAS} required
              onChange={(e) => escolher(e.target.files?.[0] ?? null)} />
            <p className="field-helper">PDF, Word, Excel ou imagem, até 4 MB.{arquivo ? ` Selecionado: ${tamanhoLegivel(arquivo.size)}.` : ""}</p>
          </div>
          <CamposDocumento f={f} muda={muda} sufixo="novo" />
        </div>
      </fieldset>
      <div className="form-actions">
        <button type="submit" className="btn-primary" disabled={enviando}>{enviando ? "Enviando..." : "Enviar documento"}</button>
        <button type="button" className="btn-secondary" onClick={onCancelar}>Cancelar</button>
      </div>
      <Erro texto={erro} />
    </form>
  );
}

function FormEditar({ doc, onSalvo, onCancelar }: { doc: Documento; onSalvo: () => void; onCancelar: () => void }) {
  const [f, setF] = useState<Campos>({
    titulo: doc.titulo, categoria: doc.categoria, visibilidade: doc.visibilidade,
    descricao: doc.descricao ?? "", dataDocumento: doc.data_documento ?? "",
  });
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const muda = <K extends keyof Campos>(k: K, v: Campos[K]) => setF((x) => ({ ...x, [k]: v }));

  async function salvar(e: FormEvent) {
    e.preventDefault();
    setSalvando(true);
    setErro(null);
    try {
      const res = await fetch(`/api/condominio-documentos/${doc.id}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ acao: "editar", ...f }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "Não foi possível salvar.");
      onSalvo();
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Erro ao salvar.");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <form className="risk-form" onSubmit={salvar} style={{ marginTop: "0.75rem" }}>
      <fieldset className="form-section">
        <div className="form-grid"><CamposDocumento f={f} muda={muda} sufixo={`ed-${doc.id}`} /></div>
      </fieldset>
      <p className="text-muted" style={{ fontSize: "0.8rem" }}>Para trocar o arquivo, envie um documento novo e arquive este.</p>
      <div className="form-actions">
        <button type="submit" className="btn-primary" disabled={salvando}>{salvando ? "Salvando..." : "Salvar alterações"}</button>
        <button type="button" className="btn-secondary" onClick={onCancelar}>Cancelar</button>
      </div>
      <Erro texto={erro} />
    </form>
  );
}

export default function Documentos() {
  const [documentos, setDocumentos] = useState<Documento[]>([]);
  const [podeEditar, setPodeEditar] = useState(false);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [sucesso, setSucesso] = useState<string | null>(null);
  const [mostrarNovo, setMostrarNovo] = useState(false);
  const [editando, setEditando] = useState<number | null>(null);
  const [busca, setBusca] = useState("");
  const [categoria, setCategoria] = useState("");
  const [verArquivados, setVerArquivados] = useState(false);

  function carregar() {
    fetch("/api/condominio-documentos")
      .then((r) => r.json())
      .then((d) => {
        if (d.error) throw new Error(d.error);
        setDocumentos(d.documentos || []);
        setPodeEditar(!!d.podeEditar);
      })
      .catch((e) => setErro(e.message || "Erro ao carregar os documentos."))
      .finally(() => setCarregando(false));
  }
  useEffect(carregar, []);

  async function arquivar(doc: Documento) {
    setErro(null);
    setSucesso(null);
    const acao = doc.arquivado_em ? "reativar" : "arquivar";
    try {
      const res = await fetch(`/api/condominio-documentos/${doc.id}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ acao }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "Não foi possível alterar.");
      setSucesso(acao === "arquivar" ? "Documento arquivado — não aparece mais para os moradores." : "Documento reativado.");
      carregar();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro ao alterar o documento.");
    }
  }

  const filtrar = (d: Documento) => {
    if (categoria && d.categoria !== categoria) return false;
    if (!busca.trim()) return true;
    const termo = busca.trim().toLocaleLowerCase("pt-BR");
    return [d.titulo, d.descricao ?? "", d.nome_arquivo].some((t) => t.toLocaleLowerCase("pt-BR").includes(termo));
  };
  const ativos = useMemo(() => documentos.filter((d) => !d.arquivado_em && filtrar(d)), [documentos, busca, categoria]); // eslint-disable-line react-hooks/exhaustive-deps
  const arquivados = useMemo(() => documentos.filter((d) => d.arquivado_em && filtrar(d)), [documentos, busca, categoria]); // eslint-disable-line react-hooks/exhaustive-deps
  const grupos = CATEGORIAS_DOCUMENTO
    .map((c) => ({ ...c, itens: ativos.filter((d) => d.categoria === c.valor) }))
    .filter((g) => g.itens.length > 0);

  const renderDoc = (d: Documento) => (
    <div key={d.id} style={{ padding: "0.85rem 0", borderTop: "1px solid var(--mc-borda, #E4E7EE)" }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: "0.75rem", flexWrap: "wrap", alignItems: "baseline" }}>
        <a href={`/api/condominio-documentos/${d.id}/arquivo`} target="_blank" rel="noopener noreferrer"
          style={{ fontWeight: 600, fontSize: "1rem" }}>
          {d.titulo}
        </a>
        <span style={{ display: "flex", gap: "0.5rem", alignItems: "center", flexWrap: "wrap" }}>
          {d.visibilidade === "administracao" && <span className="status-tag" style={{ marginTop: 0 }}>Só administração</span>}
          {d.arquivado_em && <span className="status-tag" style={{ marginTop: 0 }}>Arquivado</span>}
          <a className={cs.acaoTabela} href={`/api/condominio-documentos/${d.id}/arquivo?baixar=1`}>Baixar</a>
        </span>
      </div>
      {d.descricao && <div style={{ fontSize: "0.9rem", marginTop: "0.25rem", whiteSpace: "pre-line" }}>{d.descricao}</div>}
      <div className={cs.meta} style={{ marginTop: "0.25rem" }}>
        {rotuloTipo(d.tipo_arquivo)} · {tamanhoLegivel(d.tamanho_bytes)}
        {d.data_documento ? ` · documento de ${formatarData(d.data_documento)}` : ""}
        {` · enviado em ${new Date(d.criado_em).toLocaleDateString("pt-BR")}`}
        {podeEditar && d.criado_por_nome ? ` por ${d.criado_por_nome}` : ""}
      </div>
      {podeEditar && editando !== d.id && (
        <div className={cs.acoesLinha} style={{ justifyContent: "flex-start", marginTop: "0.5rem" }}>
          <button type="button" className={cs.acaoTabela} onClick={() => { setEditando(d.id); setSucesso(null); }}>Editar</button>
          <button type="button" className={cs.acaoTabela} onClick={() => arquivar(d)}>{d.arquivado_em ? "Reativar" : "Arquivar"}</button>
        </div>
      )}
      {editando === d.id && (
        <FormEditar doc={d} onCancelar={() => setEditando(null)}
          onSalvo={() => { setEditando(null); setSucesso("Documento atualizado."); carregar(); }} />
      )}
    </div>
  );

  return (
    <>
      <section className="content-block">
        <div className="container">
          <span className="eyebrow">Gestão de Condomínio</span>
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "1rem" }}>
            <h1>Documentos</h1>
            {podeEditar && !mostrarNovo && (
              <button type="button" className={cs.botaoPrimario} style={{ border: 0, cursor: "pointer" }}
                onClick={() => { setMostrarNovo(true); setSucesso(null); }}>
                <span style={{ fontSize: 18, lineHeight: 1 }}>+</span>Novo documento
              </button>
            )}
          </div>
          <p className="lede">Regimento, convenção, normas, contratos, atas e prestação de contas do condomínio.</p>

          {sucesso && (
            <div className="success-banner">
              <span className="success-icon">✓</span><span className="success-text"><strong>{sucesso}</strong></span>
            </div>
          )}

          {podeEditar && mostrarNovo && (
            <FormNovo onCancelar={() => setMostrarNovo(false)}
              onEnviado={() => { setMostrarNovo(false); setSucesso("Documento enviado."); carregar(); }} />
          )}

          {carregando && <p className="text-muted" style={{ marginTop: "2rem" }}>Carregando...</p>}
          <Erro texto={erro} />

          {!carregando && documentos.length > 0 && (
            <div className="form-grid" style={{ marginTop: "1.5rem" }}>
              <div className="form-field">
                <label htmlFor="busca-doc">Buscar</label>
                <input id="busca-doc" type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Título ou descrição" />
              </div>
              <div className="form-field">
                <label htmlFor="filtro-cat">Categoria</label>
                <select id="filtro-cat" value={categoria} onChange={(e) => setCategoria(e.target.value)}>
                  <option value="">Todas</option>
                  {CATEGORIAS_DOCUMENTO.map((c) => <option key={c.valor} value={c.valor}>{c.rotulo}</option>)}
                </select>
              </div>
            </div>
          )}

          {!carregando && (
            <div style={{ marginTop: "1.5rem" }}>
              {documentos.filter((d) => !d.arquivado_em).length === 0 && (
                <p className="text-muted">
                  {podeEditar ? "Nenhum documento ainda. Comece pelo regimento interno e pela convenção." : "Nenhum documento disponível ainda."}
                </p>
              )}
              {documentos.some((d) => !d.arquivado_em) && grupos.length === 0 && (
                <p className="text-muted">Nenhum documento encontrado com esse filtro.</p>
              )}
              {grupos.map((g) => (
                <div key={g.valor} className="dash-panel" style={{ marginBottom: "1rem" }}>
                  <div className="dash-panel-body" style={{ padding: "1rem 1.25rem 0.25rem" }}>
                    <div className={cs.categoria} style={{ marginBottom: "0.4rem" }}>{rotuloCategoria(g.valor)} ({g.itens.length})</div>
                    {g.itens.map(renderDoc)}
                  </div>
                </div>
              ))}

              {arquivados.length > 0 && (
                <div style={{ marginTop: "2rem" }}>
                  <button type="button" className={cs.acaoTabela} onClick={() => setVerArquivados(!verArquivados)} aria-expanded={verArquivados}>
                    {verArquivados ? "Esconder" : "Mostrar"} arquivados ({arquivados.length})
                  </button>
                  {verArquivados && (
                    <div className="dash-panel" style={{ marginTop: "1rem" }}>
                      <div className="dash-panel-body" style={{ padding: "0.25rem 1.25rem" }}>{arquivados.map(renderDoc)}</div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </section>
      <Footer />
    </>
  );
}
