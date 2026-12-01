"use client";

import { useState, useEffect } from "react";
import { useParams } from "next/navigation";
import Footer from "@/components/Footer";
import {
  STATUS_CHAMADO,
  URGENCIAS,
  acoesDoMorador,
  estaAtrasado,
  exigeJustificativa,
  tempoDesde,
} from "@/lib/condominioRegras";

type Fornecedor = { id: number; nome_fantasia: string; ativo?: boolean };
type Categoria = { id: number; nome: string; ativo: boolean };

type ChamadoDetalhe = {
  id: number;
  titulo: string;
  descricao: string | null;
  urgencia: string | null;
  status: string;
  prazo_sla: string | null;
  global: boolean;
  area_comum: boolean;
  aberto_por_nome: string;
  aberto_por_unidade: string | null;
  criado_em: string;
  categoria_id: number | null;
  categoria: string | null;
  fornecedor_id: number | null;
  fornecedor: string | null;
};

type Mensagem = {
  id: number;
  autor_nome: string;
  texto: string;
  visivel_condomino: boolean;
  criado_em: string;
};

type HistoricoItem = {
  id: number;
  status_anterior: string | null;
  status_novo: string;
  justificativa: string | null;
  global: boolean | null;
  autor_nome: string | null;
  criado_em: string;
  fornecedor: string | null;
};

type Anexo = {
  id: number;
  arquivo_url: string;
  tipo_anexo: string;
  enviado_por_nome: string;
  criado_em: string;
};

function classeUrgencia(urgencia: string | null): string {
  if (urgencia === "Urgente") return "badge badge-critico";
  if (urgencia === "Normal") return "badge badge-baixo";
  return "";
}

function formatDataHora(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
}

function LinhaCampo({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <tr>
      <td style={{ color: "var(--text-muted)", width: "40%", whiteSpace: "normal" }}>{label}</td>
      <td style={{ fontWeight: 500, whiteSpace: "normal" }}>{value}</td>
    </tr>
  );
}

export default function DetalheDoChamado() {
  const params = useParams<{ id: string }>();
  const [chamado, setChamado] = useState<ChamadoDetalhe | null>(null);
  const [perfil, setPerfil] = useState<string | null>(null);
  const [eAutor, setEAutor] = useState(false);
  const [acaoAutor, setAcaoAutor] = useState("");
  const [justificativaAutor, setJustificativaAutor] = useState("");
  const [salvandoAutor, setSalvandoAutor] = useState(false);
  const [erroAutor, setErroAutor] = useState<string | null>(null);
  const [sucessoAutor, setSucessoAutor] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  const [fornecedores, setFornecedores] = useState<Fornecedor[]>([]);
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [statusForm, setStatusForm] = useState("");
  const [urgenciaForm, setUrgenciaForm] = useState("");
  const [categoriaForm, setCategoriaForm] = useState("");
  const [fornecedorForm, setFornecedorForm] = useState("");
  const [globalForm, setGlobalForm] = useState(false);
  const [justificativaForm, setJustificativaForm] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [erroSalvar, setErroSalvar] = useState<string | null>(null);
  const [sucessoSalvar, setSucessoSalvar] = useState(false);

  const [mensagens, setMensagens] = useState<Mensagem[]>([]);
  const [carregandoMensagens, setCarregandoMensagens] = useState(true);
  const [textoMensagem, setTextoMensagem] = useState("");
  const [notaInterna, setNotaInterna] = useState(false);
  const [enviandoMensagem, setEnviandoMensagem] = useState(false);
  const [erroMensagem, setErroMensagem] = useState<string | null>(null);

  const [historico, setHistorico] = useState<HistoricoItem[]>([]);
  const [carregandoHistorico, setCarregandoHistorico] = useState(true);

  const [anexos, setAnexos] = useState<Anexo[]>([]);
  const [carregandoAnexos, setCarregandoAnexos] = useState(true);
  const [enviandoAnexo, setEnviandoAnexo] = useState(false);
  const [erroAnexo, setErroAnexo] = useState<string | null>(null);

  function carregarChamado() {
    if (!params?.id) return;
    setCarregando(true);
    setErro(null);
    fetch(`/api/chamados/${params.id}`)
      .then((r) => r.json())
      .then((d) => {
        if (d.error) throw new Error(d.error);
        setChamado(d.chamado);
        setPerfil(d.perfil);
        setEAutor(Boolean(d.eAutor));
        setStatusForm(d.chamado.status);
        setUrgenciaForm(d.chamado.urgencia ?? "Normal");
        setCategoriaForm(d.chamado.categoria_id ? String(d.chamado.categoria_id) : "");
        setFornecedorForm(d.chamado.fornecedor_id ? String(d.chamado.fornecedor_id) : "");
        setGlobalForm(d.chamado.global);
      })
      .catch((e) => setErro(e.message || "Erro ao carregar o chamado."))
      .finally(() => setCarregando(false));
  }

  function carregarMensagens() {
    if (!params?.id) return;
    setCarregandoMensagens(true);
    fetch(`/api/chamados/${params.id}/mensagens`)
      .then((r) => r.json())
      .then((d) => setMensagens(d.mensagens || []))
      .catch(() => setMensagens([]))
      .finally(() => setCarregandoMensagens(false));
  }

  function carregarHistorico() {
    if (!params?.id) return;
    setCarregandoHistorico(true);
    fetch(`/api/chamados/${params.id}/historico`)
      .then((r) => r.json())
      .then((d) => setHistorico(d.historico || []))
      .catch(() => setHistorico([]))
      .finally(() => setCarregandoHistorico(false));
  }

  function carregarAnexos() {
    if (!params?.id) return;
    setCarregandoAnexos(true);
    fetch(`/api/chamados/${params.id}/anexos`)
      .then((r) => r.json())
      .then((d) => setAnexos(d.anexos || []))
      .catch(() => setAnexos([]))
      .finally(() => setCarregandoAnexos(false));
  }

  async function handleEnviarAnexo(e: React.ChangeEvent<HTMLInputElement>) {
    const arquivo = e.target.files?.[0];
    e.target.value = "";
    if (!arquivo || !params?.id) return;

    setEnviandoAnexo(true);
    setErroAnexo(null);
    try {
      const formData = new FormData();
      formData.append("arquivo", arquivo);
      const res = await fetch(`/api/chamados/${params.id}/anexos`, { method: "POST", body: formData });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "Falha ao enviar o anexo.");
      carregarAnexos();
    } catch (err) {
      setErroAnexo(err instanceof Error ? err.message : "Erro ao enviar o anexo.");
    } finally {
      setEnviandoAnexo(false);
    }
  }

  useEffect(() => {
    carregarChamado();
    carregarMensagens();
    carregarHistorico();
    carregarAnexos();
    fetch("/api/fornecedores")
      .then((r) => r.json())
      .then((d) => setFornecedores(d.fornecedores || []))
      .catch(() => setFornecedores([]));
    fetch("/api/condominio-config")
      .then((r) => r.json())
      .then((d) => setCategorias(d.categorias || []))
      .catch(() => setCategorias([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params?.id]);

  // Só o síndico movimenta o chamado; o conselheiro acompanha e escreve
  // mensagens, inclusive nota interna.
  const gerente = perfil === "sindico";
  const notaInternaPermitida = perfil === "sindico" || perfil === "conselheiro";

  // Fornecedores desativados não aparecem para escolha — a não ser o que já
  // está atribuído a este chamado, para não sumir do campo.
  const fornecedoresSelecionaveis = fornecedores.filter(
    (f) => f.ativo !== false || (chamado?.fornecedor_id != null && f.id === chamado.fornecedor_id)
  );
  const categoriasSelecionaveis = categorias.filter(
    (c) => c.ativo !== false || (chamado?.categoria_id != null && c.id === chamado.categoria_id)
  );
  const justificativaObrigatoria = !!chamado && exigeJustificativa(chamado.status, statusForm);

  async function handleAcaoAutor(e: React.FormEvent) {
    e.preventDefault();
    if (!chamado || !acaoAutor) return;
    setSalvandoAutor(true);
    setErroAutor(null);
    setSucessoAutor(null);
    try {
      const res = await fetch(`/api/chamados/${chamado.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: acaoAutor, justificativa: justificativaAutor.trim() || undefined }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "Falha ao atualizar o chamado.");
      setSucessoAutor(`Chamado atualizado para "${acaoAutor}".`);
      setAcaoAutor("");
      setJustificativaAutor("");
      carregarChamado();
      carregarHistorico();
    } catch (err) {
      setErroAutor(err instanceof Error ? err.message : "Erro ao atualizar o chamado.");
    } finally {
      setSalvandoAutor(false);
    }
  }

  async function handleSalvar(e: React.FormEvent) {
    e.preventDefault();
    if (!chamado) return;
    setSalvando(true);
    setErroSalvar(null);
    setSucessoSalvar(false);
    try {
      const res = await fetch(`/api/chamados/${chamado.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        // Status só vai quando muda.
        body: JSON.stringify({
          ...(statusForm !== chamado.status ? { status: statusForm } : {}),
          ...(urgenciaForm !== chamado.urgencia ? { urgencia: urgenciaForm } : {}),
          ...(categoriaForm && Number(categoriaForm) !== chamado.categoria_id ? { categoriaId: Number(categoriaForm) } : {}),
          fornecedorId: fornecedorForm ? Number(fornecedorForm) : null,
          global: globalForm,
          justificativa: justificativaForm.trim() || undefined,
        }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "Falha ao salvar.");
      setSucessoSalvar(true);
      setJustificativaForm("");
      carregarChamado();
      carregarHistorico();
    } catch (err) {
      setErroSalvar(err instanceof Error ? err.message : "Erro ao salvar.");
    } finally {
      setSalvando(false);
    }
  }

  async function handleEnviarMensagem(e: React.FormEvent) {
    e.preventDefault();
    if (!params?.id) return;
    setEnviandoMensagem(true);
    setErroMensagem(null);
    try {
      const res = await fetch(`/api/chamados/${params.id}/mensagens`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ texto: textoMensagem, visivelCondomino: !notaInterna }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "Falha ao enviar a mensagem.");
      setTextoMensagem("");
      setNotaInterna(false);
      carregarMensagens();
    } catch (err) {
      setErroMensagem(err instanceof Error ? err.message : "Erro ao enviar a mensagem.");
    } finally {
      setEnviandoMensagem(false);
    }
  }

  return (
    <>
      <section className="content-block">
        <div className="container">
          <span className="eyebrow">Gestão de Condomínio</span>
          <div className="page-header-row">
            <h1>Chamado {chamado ? `#${chamado.id}` : ""}</h1>
          </div>

          {carregando && <p className="text-muted" style={{ marginTop: "1.5rem" }}>Carregando...</p>}

          {erro && (
            <div className="error-banner" style={{ marginTop: "1.5rem" }}>
              <span className="success-icon error-icon">!</span>
              <span className="success-text">
                <strong>Não foi possível carregar este chamado.</strong>
                <span>{erro}</span>
              </span>
            </div>
          )}

          {!carregando && !erro && chamado && (
            <div className="dashboard" style={{ marginTop: "1.5rem" }}>
              <div style={{ display: "flex", gap: "0.75rem", alignItems: "center", flexWrap: "wrap" }}>
                {chamado.urgencia && <span className={classeUrgencia(chamado.urgencia)} style={{ alignSelf: "center", padding: "0.3rem 0.75rem" }}>{chamado.urgencia}</span>}
                <span className="status-tag" style={{ fontSize: "0.8rem", marginTop: 0, padding: "0.3rem 0.75rem" }}>Status: {chamado.status}</span>
                {chamado.global && <span className="status-tag" style={{ fontSize: "0.8rem", marginTop: 0, padding: "0.3rem 0.75rem" }}>Visível a todos</span>}
                {estaAtrasado(chamado.prazo_sla, chamado.status) && (
                  <span className="report-vencida" style={{ fontSize: "0.85rem" }}>
                    <span className="legend-dot" style={{ background: "var(--danger)" }} />
                    Atrasado
                  </span>
                )}
              </div>

              <div className="dash-panel">
                <div className="dash-panel-header">Identificação</div>
                <div className="dash-panel-body">
                  <table className="dash-table">
                    <tbody>
                      <LinhaCampo label="Título" value={chamado.titulo} />
                      <LinhaCampo label="Descrição" value={chamado.descricao || "—"} />
                      <LinhaCampo label="Categoria" value={chamado.categoria || "—"} />
                      <LinhaCampo label="Aberto por" value={chamado.aberto_por_nome} />
                      <LinhaCampo label="Local" value={chamado.area_comum ? "Área comum" : chamado.aberto_por_unidade || "—"} />
                      <LinhaCampo label="Aberto em" value={`${formatDataHora(chamado.criado_em)} (${tempoDesde(chamado.criado_em)})`} />
                      <LinhaCampo label="Prazo de atendimento" value={formatDataHora(chamado.prazo_sla)} />
                      <LinhaCampo label="Fornecedor responsável" value={chamado.fornecedor || "—"} />
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Ação principal logo após a identificação, antes de anexos e histórico. */}
              {gerente && (
                <div className="dash-panel">
                  <div className="dash-panel-header">Atualizar Chamado</div>
                  <div className="dash-panel-body">
                    <p className="field-helper" style={{ marginTop: 0, marginBottom: "1rem" }}>
                      Cancelar e reabrir exigem justificativa. Nas demais mudanças, o comentário é opcional
                      e fica no histórico. Mudar a urgência recalcula o prazo.
                    </p>
                    <form onSubmit={handleSalvar} className="form-grid" style={{ maxWidth: "34rem" }}>
                      <div className="form-field">
                        <label htmlFor="statusForm">Status</label>
                        <select id="statusForm" value={statusForm} onChange={(e) => setStatusForm(e.target.value)}>
                          {STATUS_CHAMADO.map((s) => <option key={s} value={s}>{s}</option>)}
                        </select>
                      </div>
                      <div className="form-field">
                        <label htmlFor="urgenciaForm">Urgência</label>
                        <select id="urgenciaForm" value={urgenciaForm} onChange={(e) => setUrgenciaForm(e.target.value)}>
                          {URGENCIAS.map((u) => <option key={u} value={u}>{u}</option>)}
                        </select>
                      </div>
                      <div className="form-field">
                        <label htmlFor="categoriaForm">Categoria</label>
                        <select id="categoriaForm" value={categoriaForm} onChange={(e) => setCategoriaForm(e.target.value)}>
                          {!categoriaForm && <option value="">—</option>}
                          {categoriasSelecionaveis.map((c) => (
                            <option key={c.id} value={c.id}>{c.nome}{c.ativo === false ? " (inativa)" : ""}</option>
                          ))}
                        </select>
                      </div>
                      <div className="form-field">
                        <label htmlFor="fornecedorForm">Fornecedor Responsável</label>
                        <select id="fornecedorForm" value={fornecedorForm} onChange={(e) => setFornecedorForm(e.target.value)}>
                          <option value="">Nenhum</option>
                          {fornecedoresSelecionaveis.map((f) => (
                            <option key={f.id} value={f.id}>
                              {f.nome_fantasia}{f.ativo === false ? " (inativo)" : ""}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="form-field form-field-wide">
                        <label style={{ display: "flex", alignItems: "center", gap: "0.5rem", fontWeight: 400 }}>
                          <input
                            type="checkbox"
                            checked={globalForm}
                            onChange={(e) => setGlobalForm(e.target.checked)}
                          />
                          Visível a todos os condôminos (ex.: problema em área comum)
                        </label>
                      </div>
                      <div className="form-field form-field-wide">
                        <label htmlFor="justificativaForm">
                          {justificativaObrigatoria ? "Justificativa (obrigatória)" : "Comentário (opcional)"}
                        </label>
                        <textarea
                          id="justificativaForm"
                          rows={3}
                          value={justificativaForm}
                          onChange={(e) => setJustificativaForm(e.target.value)}
                          required={justificativaObrigatoria}
                          placeholder="Ex.: Fornecedor acionado, visita agendada para amanhã às 10h."
                        />
                      </div>
                      <div className="form-field-wide form-actions">
                        <button type="submit" className="btn-primary" disabled={salvando}>
                          {salvando ? "Salvando..." : "Salvar"}
                        </button>
                        {sucessoSalvar && <span className="text-muted" style={{ fontSize: "0.85rem" }}>Salvo.</span>}
                      </div>
                      {erroSalvar && (
                        <div className="error-banner form-field-wide" style={{ marginTop: 0 }}>
                          <span className="success-icon error-icon">!</span>
                          <span className="success-text">{erroSalvar}</span>
                        </div>
                      )}
                    </form>
                  </div>
                </div>
              )}

              {!gerente && eAutor && acoesDoMorador(chamado.status).length > 0 && (
                <div className="dash-panel">
                  <div className="dash-panel-header">Atualizar meu chamado</div>
                  <div className="dash-panel-body">
                    <form onSubmit={handleAcaoAutor} className="form-grid" style={{ maxWidth: "34rem" }}>
                      <div className="form-field form-field-wide">
                        <span style={{ fontSize: "0.85rem", fontWeight: 600 }}>O que você quer fazer?</span>
                        {acoesDoMorador(chamado.status).map((a) => (
                          <label key={a.status} style={{ display: "flex", alignItems: "flex-start", gap: "0.5rem", fontWeight: 400, marginTop: "0.5rem" }}>
                            <input
                              type="radio"
                              name="acaoAutor"
                              value={a.status}
                              checked={acaoAutor === a.status}
                              onChange={() => setAcaoAutor(a.status)}
                              style={{ marginTop: "0.2rem" }}
                            />
                            <span>
                              <strong>{a.rotulo}</strong>
                              <span className="text-muted" style={{ display: "block", fontSize: "0.8rem" }}>{a.dica}</span>
                            </span>
                          </label>
                        ))}
                      </div>
                      <div className="form-field form-field-wide">
                        <label htmlFor="justificativaAutor">
                          {acaoAutor && exigeJustificativa(chamado.status, acaoAutor) ? "Motivo (obrigatório)" : "Comentário (opcional)"}
                        </label>
                        <textarea
                          id="justificativaAutor"
                          rows={3}
                          value={justificativaAutor}
                          onChange={(e) => setJustificativaAutor(e.target.value)}
                          placeholder={acaoAutor && exigeJustificativa(chamado.status, acaoAutor) ? "Explique o motivo." : "Se quiser, deixe um comentário."}
                          required={!!acaoAutor && exigeJustificativa(chamado.status, acaoAutor)}
                        />
                      </div>
                      <div className="form-field-wide form-actions">
                        <button type="submit" className="btn-primary" disabled={salvandoAutor || !acaoAutor}>
                          {salvandoAutor ? "Salvando..." : "Confirmar"}
                        </button>
                        {sucessoAutor && <span className="text-muted" style={{ fontSize: "0.85rem" }}>{sucessoAutor}</span>}
                      </div>
                      {erroAutor && (
                        <div className="error-banner form-field-wide" style={{ marginTop: 0 }}>
                          <span className="success-icon error-icon">!</span>
                          <span className="success-text">{erroAutor}</span>
                        </div>
                      )}
                    </form>
                  </div>
                </div>
              )}

              <div className="dash-panel">
                <div className="dash-panel-header">Anexos</div>
                <div className="dash-panel-body">
                  {carregandoAnexos && <p className="text-muted" style={{ fontSize: "0.85rem" }}>Carregando...</p>}

                  {!carregandoAnexos && anexos.length === 0 && (
                    <p className="text-muted" style={{ fontSize: "0.85rem", marginTop: 0, marginBottom: "1rem" }}>
                      Nenhum anexo enviado ainda.
                    </p>
                  )}

                  {!carregandoAnexos && anexos.length > 0 && (
                    <div className="anexos-grid" style={{ marginBottom: "1rem" }}>
                      {anexos.map((a) => (
                        <a key={a.id} href={a.arquivo_url} target="_blank" rel="noopener noreferrer" className="anexo-card">
                          {a.tipo_anexo.startsWith("image/") ? (
                            <img src={a.arquivo_url} alt={`Anexo enviado por ${a.enviado_por_nome}`} />
                          ) : (
                            <div className="anexo-card-pdf">PDF</div>
                          )}
                          <span className="anexo-card-meta">{a.enviado_por_nome} · {formatDataHora(a.criado_em)}</span>
                        </a>
                      ))}
                    </div>
                  )}

                  <label htmlFor="anexoInput" className="btn-secondary" style={{ display: "inline-block", cursor: "pointer" }}>
                    {enviandoAnexo ? "Enviando..." : "+ Adicionar foto ou PDF"}
                  </label>
                  <input
                    id="anexoInput"
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/heic,image/heif,application/pdf"
                    onChange={handleEnviarAnexo}
                    disabled={enviandoAnexo}
                    style={{ display: "none" }}
                  />
                  <p className="field-helper" style={{ marginTop: "0.5rem", marginBottom: 0 }}>
                    Foto (JPEG, PNG, WEBP, HEIC) ou PDF, até 8 MB.
                  </p>

                  {erroAnexo && (
                    <div className="error-banner" style={{ marginTop: "0.75rem" }}>
                      <span className="success-icon error-icon">!</span>
                      <span className="success-text">{erroAnexo}</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="dash-panel">
                <div className="dash-panel-header">Histórico</div>
                <div className="dash-panel-body">
                  {carregandoHistorico && <p className="text-muted" style={{ fontSize: "0.85rem" }}>Carregando...</p>}

                  {!carregandoHistorico && historico.length === 0 && (
                    <p className="text-muted" style={{ fontSize: "0.85rem", margin: 0 }}>
                      Nenhuma movimentação registrada ainda.
                    </p>
                  )}

                  {!carregandoHistorico && historico.length > 0 && (
                    <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                      {historico.map((h) => (
                        <div key={h.id} className="dash-panel" style={{ marginBottom: 0, background: "var(--bg)" }}>
                          <div className="dash-panel-body" style={{ padding: "0.75rem 1rem" }}>
                            <div style={{ display: "flex", justifyContent: "space-between", gap: "0.75rem", fontSize: "0.78rem", color: "var(--text-muted)", marginBottom: "0.35rem", flexWrap: "wrap" }}>
                              <strong style={{ color: "var(--text)" }}>
                                {h.status_anterior ? `${h.status_anterior} → ${h.status_novo}` : `Chamado aberto — ${h.status_novo}`}
                              </strong>
                              <span>{formatDataHora(h.criado_em)}{h.autor_nome ? ` · ${h.autor_nome}` : ""}</span>
                            </div>
                            {h.justificativa && (
                              <p style={{ margin: "0 0 0.35rem", fontSize: "0.88rem", whiteSpace: "pre-wrap" }}>{h.justificativa}</p>
                            )}
                            <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
                              {h.fornecedor && <span className="status-tag">Fornecedor: {h.fornecedor}</span>}
                              {h.global && <span className="status-tag">Visível a todos</span>}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="dash-panel">
                <div className="dash-panel-header">Mensagens</div>
                <div className="dash-panel-body">
                  {carregandoMensagens && <p className="text-muted" style={{ fontSize: "0.85rem" }}>Carregando...</p>}

                  {!carregandoMensagens && mensagens.length === 0 && (
                    <p className="text-muted" style={{ fontSize: "0.85rem", marginTop: 0 }}>
                      Nenhuma mensagem ainda.
                    </p>
                  )}

                  {!carregandoMensagens && mensagens.map((m) => (
                    <div key={m.id} className="dash-panel" style={{ marginBottom: "0.75rem", background: "var(--bg)" }}>
                      <div className="dash-panel-body" style={{ padding: "0.75rem 1rem" }}>
                        <div style={{ display: "flex", justifyContent: "space-between", gap: "0.75rem", fontSize: "0.78rem", color: "var(--text-muted)", marginBottom: "0.35rem" }}>
                          <strong style={{ color: "var(--text)" }}>{m.autor_nome}</strong>
                          <span>
                            {formatDataHora(m.criado_em)}
                            {!m.visivel_condomino && <span className="status-tag" style={{ marginLeft: "0.5rem" }}>Nota interna</span>}
                          </span>
                        </div>
                        <p style={{ margin: 0, fontSize: "0.9rem", whiteSpace: "pre-wrap" }}>{m.texto}</p>
                      </div>
                    </div>
                  ))}

                  <form onSubmit={handleEnviarMensagem} className="form-grid" style={{ maxWidth: "34rem", marginTop: "1rem" }}>
                    <div className="form-field form-field-wide">
                      <label htmlFor="textoMensagem">Nova mensagem</label>
                      <textarea
                        id="textoMensagem"
                        rows={2}
                        value={textoMensagem}
                        onChange={(e) => setTextoMensagem(e.target.value)}
                        required
                      />
                    </div>
                    {notaInternaPermitida && (
                      <div className="form-field form-field-wide">
                        <label style={{ display: "flex", alignItems: "center", gap: "0.5rem", fontWeight: 400 }}>
                          <input
                            type="checkbox"
                            checked={notaInterna}
                            onChange={(e) => setNotaInterna(e.target.checked)}
                          />
                          Nota interna (não visível ao condômino)
                        </label>
                      </div>
                    )}
                    <div className="form-field-wide form-actions">
                      <button type="submit" className="btn-primary" disabled={enviandoMensagem}>
                        {enviandoMensagem ? "Enviando..." : "Enviar mensagem"}
                      </button>
                    </div>
                    {erroMensagem && (
                      <div className="error-banner form-field-wide" style={{ marginTop: 0 }}>
                        <span className="success-icon error-icon">!</span>
                        <span className="success-text">{erroMensagem}</span>
                      </div>
                    )}
                  </form>
                </div>
              </div>
            </div>
          )}

          <a
            href="/condominio/chamados"
            className="status-tag"
            style={{ marginTop: "2.5rem", display: "inline-block" }}
          >
            ← Voltar para Chamados
          </a>
        </div>
      </section>
      <Footer />
    </>
  );
}
