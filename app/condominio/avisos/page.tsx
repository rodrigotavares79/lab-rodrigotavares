"use client";

import { useEffect, useState, FormEvent } from "react";
import Footer from "@/components/Footer";
import cs from "../condominio.module.css";
import { ASSINATURAS_AVISO, CATEGORIAS_AVISO, avisoVisivel } from "@/lib/condominioAvisos";
import { formatarData } from "@/lib/condominioReservas";

type Aviso = {
  id: number; titulo: string; corpo: string; categoria: string; fixado: boolean; autor_nome: string | null;
  criado_em: string; exibir_ate: string | null; arquivado_em: string | null; atualizado_em: string | null;
  email_enviado_em: string | null; email_destinatarios: number | null; lido: boolean;
};
type Form = { titulo: string; corpo: string; categoria: string; assinatura: string; fixado: boolean; exibirAte: string; enviarEmail: boolean };

const VAZIO: Form = { titulo: "", corpo: "", categoria: "Administração", assinatura: "Síndico", fixado: false, exibirAte: "", enviarEmail: false };

function dataHora(iso: string) {
  return new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
}

async function enviar(url: string, method: string, corpo: unknown) {
  const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || "Não foi possível salvar.");
  return body;
}

function Erro({ texto }: { texto: string | null }) {
  if (!texto) return null;
  return (
    <div className="error-banner" style={{ marginTop: "0.75rem" }}>
      <span className="success-icon error-icon">!</span><span className="success-text">{texto}</span>
    </div>
  );
}

function FormAviso({ inicial, novo, onSalvar, onCancelar }: {
  inicial: Form; novo: boolean; onSalvar: (f: Form) => Promise<void>; onCancelar?: () => void;
}) {
  const [f, setF] = useState<Form>(inicial);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const muda = <K extends keyof Form>(k: K, v: Form[K]) => setF((x) => ({ ...x, [k]: v }));

  async function salvar(e: FormEvent) {
    e.preventDefault();
    setSalvando(true);
    setErro(null);
    try {
      await onSalvar(f);
      if (novo) setF(VAZIO);
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Erro ao salvar.");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <form className="risk-form" onSubmit={salvar} style={{ marginTop: novo ? undefined : "0.75rem" }}>
      <fieldset className="form-section">
        {novo && <legend>Novo aviso</legend>}
        <div className="form-grid">
          <div className="form-field form-field-wide">
            <label htmlFor={`titulo-${novo}`}>Título</label>
            <input id={`titulo-${novo}`} value={f.titulo} onChange={(e) => muda("titulo", e.target.value)} maxLength={120} required
              placeholder="Ex.: Interrupção de água na quinta-feira" />
          </div>
          <div className="form-field form-field-wide">
            <label htmlFor={`corpo-${novo}`}>Texto</label>
            <textarea id={`corpo-${novo}`} rows={5} value={f.corpo} onChange={(e) => muda("corpo", e.target.value)} maxLength={5000} required />
          </div>
          <div className="form-field">
            <label htmlFor={`categoria-${novo}`}>Categoria</label>
            <select id={`categoria-${novo}`} value={f.categoria} onChange={(e) => muda("categoria", e.target.value)}>
              {CATEGORIAS_AVISO.map((c) => <option key={c}>{c}</option>)}
            </select>
          </div>
          <div className="form-field">
            <label htmlFor={`assinatura-${novo}`}>Assinado por</label>
            <select id={`assinatura-${novo}`} value={f.assinatura} onChange={(e) => muda("assinatura", e.target.value)}>
              {ASSINATURAS_AVISO.map((c) => <option key={c}>{c}</option>)}
            </select>
          </div>
          <div className="form-field">
            <label htmlFor={`exibirAte-${novo}`}>Exibir até (opcional)</label>
            <input id={`exibirAte-${novo}`} type="date" value={f.exibirAte} onChange={(e) => muda("exibirAte", e.target.value)} />
            <p className="field-helper">Depois dessa data, o aviso sai do Início sozinho.</p>
          </div>
          <label className="form-field" style={{ flexDirection: "row", alignItems: "center", gap: "0.5rem", fontWeight: 400 }}>
            <input type="checkbox" checked={f.fixado} onChange={(e) => muda("fixado", e.target.checked)} />
            Fixar no topo do quadro (substitui o fixado atual)
          </label>
          {novo && (
            <label className="form-field form-field-wide" style={{ flexDirection: "row", alignItems: "flex-start", gap: "0.5rem", fontWeight: 400 }}>
              <input type="checkbox" checked={f.enviarEmail} onChange={(e) => muda("enviarEmail", e.target.checked)} style={{ marginTop: "0.2rem" }} />
              <span>
                Enviar também por e-mail aos moradores
                <span className="text-muted" style={{ display: "block", fontSize: "0.8rem" }}>
                  Cada morador recebe uma mensagem individual; ninguém vê o e-mail dos outros.
                </span>
              </span>
            </label>
          )}
        </div>
      </fieldset>
      <div className="form-actions">
        <button type="submit" className="btn-primary" disabled={salvando}>
          {salvando ? "Salvando..." : novo ? "Publicar aviso" : "Salvar alterações"}
        </button>
        {onCancelar && <button type="button" className="btn-secondary" onClick={onCancelar}>Cancelar</button>}
      </div>
      <Erro texto={erro} />
    </form>
  );
}

export default function Avisos() {
  const [avisos, setAvisos] = useState<Aviso[]>([]);
  const [hoje, setHoje] = useState("");
  const [podeEditar, setPodeEditar] = useState(false);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [sucesso, setSucesso] = useState<string | null>(null);
  const [editando, setEditando] = useState<number | null>(null);
  const [mostrarNovo, setMostrarNovo] = useState(false);
  const [verArquivados, setVerArquivados] = useState(false);

  function carregar() {
    fetch("/api/comunicados")
      .then((r) => r.json())
      .then((d) => {
        if (d.error) throw new Error(d.error);
        setAvisos(d.avisos || []);
        setHoje(d.hoje);
        setPodeEditar(!!d.podeEditar);
      })
      .catch((e) => setErro(e.message || "Erro ao carregar os avisos."))
      .finally(() => setCarregando(false));
  }
  useEffect(carregar, []);

  async function publicar(f: Form) {
    const r = await enviar("/api/comunicados", "POST", f);
    setSucesso(
      "Aviso publicado." +
        (f.enviarEmail ? (r.emailsEnviados > 0 ? ` Enviado por e-mail a ${r.emailsEnviados} morador(es).` : " Nenhum e-mail foi enviado (sem destinatários válidos ou envio desativado).") : "")
    );
    setMostrarNovo(false);
    carregar();
  }

  async function acao(id: number, acaoNome: string) {
    setErro(null);
    try {
      await enviar(`/api/comunicados/${id}`, "PATCH", { acao: acaoNome });
      carregar();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro ao alterar o aviso.");
    }
  }

  const emExibicao = avisos.filter((a) => avisoVisivel(a, hoje));

  // Nesta página os avisos aparecem por inteiro: os do quadro contam como
  // lidos ao abrir (a marca "Novo" continua visível até a próxima visita).
  useEffect(() => {
    for (const a of avisos) {
      if (!a.lido && hoje && avisoVisivel(a, hoje)) {
        fetch(`/api/comunicados/${a.id}/lido`, { method: "POST" }).catch(() => {});
      }
    }
  }, [avisos, hoje]);
  const foraDoQuadro = avisos.filter((a) => !avisoVisivel(a, hoje));

  const renderAviso = (a: Aviso) => {
    const visivel = avisoVisivel(a, hoje);
    return (
      <div key={a.id} className="dash-panel" style={{ marginBottom: "0.75rem", background: a.fixado ? "#F2F4FA" : undefined }}>
        <div className="dash-panel-body" style={{ padding: "1rem 1.25rem" }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: "0.75rem", flexWrap: "wrap", alignItems: "baseline" }}>
            <span style={{ display: "flex", gap: "0.6rem", alignItems: "center", flexWrap: "wrap" }}>
              <span className={cs.categoria}>{a.categoria}</span>
              {a.fixado && <span className="status-tag" style={{ marginTop: 0 }}>Fixado</span>}
              {!a.lido && <span className="status-tag" style={{ marginTop: 0, color: "var(--mc-vermelho)" }}>Novo</span>}
              {a.arquivado_em && <span className="status-tag" style={{ marginTop: 0 }}>Arquivado</span>}
              {!a.arquivado_em && !visivel && <span className="status-tag" style={{ marginTop: 0 }}>Expirado</span>}
            </span>
            <span className={cs.meta}>{a.autor_nome || "Administração"} · {dataHora(a.criado_em)}</span>
          </div>
          <div style={{ fontSize: "1.05rem", fontWeight: 600, margin: "0.4rem 0" }}>{a.titulo}</div>
          <div style={{ whiteSpace: "pre-line", fontSize: "0.92rem", lineHeight: 1.6 }}>{a.corpo}</div>
          {podeEditar && (
            <div className={cs.meta} style={{ marginTop: "0.5rem" }}>
              {a.exibir_ate ? `Exibir até ${formatarData(a.exibir_ate)}` : "Sem data para sair do quadro"}
              {a.email_enviado_em ? ` · enviado por e-mail a ${a.email_destinatarios ?? 0} morador(es) em ${dataHora(a.email_enviado_em)}` : ""}
              {a.atualizado_em ? ` · editado em ${dataHora(a.atualizado_em)}` : ""}
            </div>
          )}
          {podeEditar && editando !== a.id && (
            <div className={cs.acoesLinha} style={{ justifyContent: "flex-start", marginTop: "0.75rem" }}>
              <button type="button" className={cs.acaoTabela} onClick={() => setEditando(a.id)}>Editar</button>
              {!a.arquivado_em && (
                <button type="button" className={cs.acaoTabela} onClick={() => acao(a.id, a.fixado ? "desafixar" : "fixar")}>
                  {a.fixado ? "Desafixar" : "Fixar no topo"}
                </button>
              )}
              <button type="button" className={cs.acaoTabela} onClick={() => acao(a.id, a.arquivado_em ? "reativar" : "arquivar")}>
                {a.arquivado_em ? "Reativar" : "Arquivar"}
              </button>
            </div>
          )}
          {editando === a.id && (
            <FormAviso
              novo={false}
              inicial={{
                titulo: a.titulo, corpo: a.corpo, categoria: a.categoria,
                assinatura: (ASSINATURAS_AVISO as readonly string[]).includes(a.autor_nome ?? "") ? a.autor_nome! : "Administração",
                fixado: a.fixado, exibirAte: a.exibir_ate && a.exibir_ate >= hoje ? a.exibir_ate : "", enviarEmail: false,
              }}
              onSalvar={async (f) => {
                await enviar(`/api/comunicados/${a.id}`, "PATCH", { acao: "editar", ...f });
                setEditando(null);
                carregar();
              }}
              onCancelar={() => setEditando(null)}
            />
          )}
        </div>
      </div>
    );
  };

  return (
    <>
      <section className="content-block">
        <div className="container">
          <span className="eyebrow">Gestão de Condomínio</span>
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "1rem" }}>
            <h1>Avisos</h1>
            {podeEditar && !mostrarNovo && (
              <button type="button" className={cs.botaoPrimario} style={{ border: 0, cursor: "pointer" }} onClick={() => { setMostrarNovo(true); setSucesso(null); }}>
                <span style={{ fontSize: 18, lineHeight: 1 }}>+</span>Novo aviso
              </button>
            )}
          </div>
          <p className="lede">Comunicados da administração para os moradores.</p>

          {sucesso && (
            <div className="success-banner">
              <span className="success-icon">✓</span><span className="success-text"><strong>{sucesso}</strong></span>
            </div>
          )}

          {podeEditar && mostrarNovo && (
            <FormAviso novo inicial={VAZIO} onSalvar={publicar} onCancelar={() => setMostrarNovo(false)} />
          )}

          {carregando && <p className="text-muted" style={{ marginTop: "2rem" }}>Carregando...</p>}
          <Erro texto={erro} />

          {!carregando && (
            <div style={{ marginTop: "2rem" }}>
              {emExibicao.length === 0 && <p className="text-muted">Nenhum aviso no quadro no momento.</p>}
              {emExibicao.map(renderAviso)}

              {podeEditar && foraDoQuadro.length > 0 && (
                <div style={{ marginTop: "2rem" }}>
                  <button type="button" className={cs.acaoTabela} onClick={() => setVerArquivados(!verArquivados)} aria-expanded={verArquivados}>
                    {verArquivados ? "Esconder" : "Mostrar"} arquivados e expirados ({foraDoQuadro.length})
                  </button>
                  {verArquivados && <div style={{ marginTop: "1rem" }}>{foraDoQuadro.map(renderAviso)}</div>}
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
