"use client";

import { useCallback, useEffect, useState } from "react";
import Footer from "@/components/Footer";
import { usePerfilRiscos, SemPermissao } from "@/components/riscos/PermissoesRiscos";
import { validarTipoAtivo } from "@/lib/ativosCriticos";

// B35 · Administração → Tipos de ativo: cadastro, renomeação, descrição,
// desativação e reativação dos tipos usados no inventário de ativos críticos.
// Renomear atualiza os ativos que usam o tipo; tipo não se exclui.

type Tipo = { id: number; nome: string; descricao: string | null; ativo: boolean; ativos_criticos: number };

export default function TiposAtivo() {
  const perfil = usePerfilRiscos();
  const [tipos, setTipos] = useState<Tipo[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null);
  const [novo, setNovo] = useState<{ nome: string; descricao: string } | null>(null);
  const [editando, setEditando] = useState<{ id: number; nome: string; descricao: string } | null>(null);
  const [agindo, setAgindo] = useState(false);

  const carregar = useCallback(() => {
    fetch("/api/tipos-ativo")
      .then((r) => r.json())
      .then((d) => {
        if (d.error) throw new Error(d.error);
        setTipos(d.tipos || []);
      })
      .catch((e) => setErro(e.message || "Erro ao carregar os tipos de ativo."));
  }, []);
  useEffect(() => {
    if (perfil.carregado && perfil.permissoes.gerirUsuarios) carregar();
  }, [perfil.carregado, perfil.permissoes.gerirUsuarios, carregar]);

  async function chamar(url: string, metodo: string, corpo: unknown, ok: string) {
    setAgindo(true);
    setMsg(null);
    try {
      const r = await fetch(url, { method: metodo, headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      setMsg({ ok: true, texto: ok });
      carregar();
      return true;
    } catch (e: any) {
      setMsg({ ok: false, texto: e.message || "Não foi possível concluir." });
      return false;
    } finally {
      setAgindo(false);
    }
  }

  if (perfil.carregado && !perfil.permissoes.gerirUsuarios) {
    return (
      <>
        <SemPermissao mensagem="Só Administrador e CISO cadastram tipos de ativo." />
        <Footer />
      </>
    );
  }

  const lista = tipos ?? [];
  const erroDe = (d: { id?: number; nome: string; descricao: string } | null) => {
    if (!d) return null;
    const v = validarTipoAtivo(d, lista);
    return "erro" in v ? v.erro : null;
  };
  const erroNovo = erroDe(novo);
  const erroEdicao = erroDe(editando);
  const original = editando ? lista.find((t) => t.id === editando.id) : null;
  const vaiRenomear = !!original && original.nome !== editando!.nome.trim().replace(/\s+/g, " ");

  return (
    <>
      <section className="content-block">
        <div className="container">
          <span className="eyebrow">Administração</span>
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-end", justifyContent: "space-between", gap: "1rem" }}>
            <div>
              <h1>Tipos de ativo</h1>
              <p className="lede">
                Tipos usados no inventário de ativos e processos críticos. Renomear um tipo atualiza os ativos que já o
                usam. Tipos não são excluídos: desative para tirá-los da lista de ativos novos sem mexer nos existentes.
              </p>
            </div>
            {!novo && <button className="btn-primary" onClick={() => { setNovo({ nome: "", descricao: "" }); setMsg(null); }}>+ Novo tipo</button>}
          </div>

          {msg && (
            <div className="dash-panel" style={{ marginTop: "1.25rem", borderLeft: `4px solid ${msg.ok ? "var(--success)" : "var(--danger)"}` }}>
              <div className="dash-panel-body">{msg.texto}</div>
            </div>
          )}
          {erro && <div className="error-banner" style={{ marginTop: "1.25rem" }}><span className="success-text">{erro}</span></div>}

          {novo && (
            <div className="dash-panel" style={{ marginTop: "1.25rem" }}>
              <div className="dash-panel-header">Novo tipo de ativo</div>
              <div className="dash-panel-body">
                <div className="form-field">
                  <label htmlFor="taNome">Nome</label>
                  <input id="taNome" value={novo.nome} maxLength={60} onChange={(e) => setNovo({ ...novo, nome: e.target.value })} placeholder="Ex.: Equipamento de rede" />
                </div>
                <div className="form-field">
                  <label htmlFor="taDesc">Descrição (opcional)</label>
                  <textarea id="taDesc" rows={2} maxLength={500} value={novo.descricao} onChange={(e) => setNovo({ ...novo, descricao: e.target.value })} placeholder="O que entra neste tipo, para orientar quem cadastra ativos." />
                </div>
                {novo.nome && erroNovo && <p style={{ color: "var(--danger)", margin: "0 0 0.5rem" }}>{erroNovo}</p>}
                <div style={{ display: "flex", gap: "0.75rem" }}>
                  <button
                    className="btn-primary"
                    disabled={!!erroNovo || agindo}
                    onClick={async () => (await chamar("/api/tipos-ativo", "POST", novo, `Tipo "${novo.nome.trim()}" cadastrado.`)) && setNovo(null)}
                  >
                    Cadastrar tipo
                  </button>
                  <button className="status-tag" onClick={() => setNovo(null)}>Cancelar</button>
                </div>
              </div>
            </div>
          )}

          <div className="dash-panel" style={{ marginTop: "1.5rem" }}>
            <div className="dash-panel-header">
              {lista.length} tipo{lista.length === 1 ? "" : "s"} · {lista.filter((t) => t.ativo).length} ativo{lista.filter((t) => t.ativo).length === 1 ? "" : "s"}
            </div>
            <div className="dash-panel-body">
              {!tipos && !erro && <p className="text-muted" style={{ margin: 0 }}>Carregando...</p>}
              {tipos && (
                <div className="dash-table-scroll">
                  <table className="dash-table">
                    <thead>
                      <tr><th>Tipo</th><th>Situação</th><th style={{ textAlign: "right" }}>Ativos que usam</th><th></th></tr>
                    </thead>
                    <tbody>
                      {lista.map((t) => (
                        <tr key={t.id} style={t.ativo ? undefined : { opacity: 0.6 }}>
                          <td style={{ whiteSpace: "normal", minWidth: "16rem" }}>
                            {editando?.id === t.id ? (
                              <div>
                                <input aria-label="Nome do tipo" value={editando.nome} maxLength={60} onChange={(e) => setEditando({ ...editando, nome: e.target.value })} style={{ width: "100%" }} />
                                <textarea aria-label="Descrição" rows={2} maxLength={500} value={editando.descricao} onChange={(e) => setEditando({ ...editando, descricao: e.target.value })} style={{ width: "100%", marginTop: "0.35rem" }} placeholder="Descrição (opcional)" />
                                {erroEdicao && <div style={{ color: "var(--danger)", fontSize: "0.8rem" }}>{erroEdicao}</div>}
                                {!erroEdicao && vaiRenomear && t.ativos_criticos > 0 && (
                                  <div className="text-muted" style={{ fontSize: "0.8rem" }}>
                                    Os {t.ativos_criticos} ativo(s) com o tipo “{t.nome}” passam a usar o nome novo.
                                  </div>
                                )}
                              </div>
                            ) : (
                              <>
                                <strong>{t.nome}</strong>
                                {t.descricao && <div className="text-muted" style={{ fontSize: "0.8rem" }}>{t.descricao}</div>}
                              </>
                            )}
                          </td>
                          <td style={{ color: t.ativo ? "var(--success)" : "var(--text-muted)", fontWeight: 600 }}>{t.ativo ? "Ativo" : "Desativado"}</td>
                          <td style={{ textAlign: "right" }}>{t.ativos_criticos}</td>
                          <td style={{ whiteSpace: "nowrap", textAlign: "right" }}>
                            {editando?.id === t.id ? (
                              <>
                                <button
                                  className="btn-primary"
                                  disabled={!!erroEdicao || agindo}
                                  onClick={async () => (await chamar(`/api/tipos-ativo/${t.id}`, "PATCH", { nome: editando.nome, descricao: editando.descricao }, "Tipo atualizado.")) && setEditando(null)}
                                >
                                  Salvar
                                </button>{" "}
                                <button className="status-tag" onClick={() => setEditando(null)}>Cancelar</button>
                              </>
                            ) : (
                              <>
                                <button className="status-tag" onClick={() => { setEditando({ id: t.id, nome: t.nome, descricao: t.descricao ?? "" }); setMsg(null); }}>Editar</button>{" "}
                                <button
                                  className="status-tag"
                                  disabled={agindo}
                                  onClick={() => chamar(`/api/tipos-ativo/${t.id}`, "PATCH", { ativo: !t.ativo }, t.ativo ? `"${t.nome}" desativado: some da lista de ativos novos.` : `"${t.nome}" reativado.`)}
                                >
                                  {t.ativo ? "Desativar" : "Reativar"}
                                </button>
                              </>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>
      <Footer />
    </>
  );
}
