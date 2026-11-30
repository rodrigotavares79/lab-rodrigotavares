"use client";

import { useCallback, useEffect, useState } from "react";
import Footer from "@/components/Footer";
import { usePerfilRiscos, SemPermissao } from "@/components/riscos/PermissoesRiscos";
import { normalizarNomeProjeto, projetoComMesmoNome, validarNomeProjeto } from "@/lib/projetosRegras";
import PainelSolicitacoes from "@/components/riscos/PainelSolicitacoes";
import ImportarCadastroCSV from "@/components/riscos/ImportarCadastroCSV";

// B29 · Administração → Projetos: solicitações de inclusão pendentes,
// cadastro, renomeação e desativação de projetos. Projeto não se exclui:
// inativo some das listas de cadastro e continua nos filtros e relatórios.

type Projeto = { id: number; nome: string; ativo: boolean; descricao: string | null; riscos: number; assessments: number; ativos_criticos: number };

function dataBr(d: string | null) {
  return d ? new Date(d).toLocaleDateString("pt-BR") : "—";
}

export default function Projetos() {
  const perfil = usePerfilRiscos();
  const [projetos, setProjetos] = useState<Projeto[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null);
  const [novo, setNovo] = useState<{ nome: string; descricao: string } | null>(null);
  const [editando, setEditando] = useState<{ id: number; nome: string; descricao: string } | null>(null);
  const [agindo, setAgindo] = useState(false);
  const [mostrarInativos, setMostrarInativos] = useState(true);

  const carregar = useCallback(() => {
    fetch("/api/projetos?detalhes=1")
      .then((r) => r.json())
      .then((p) => {
        if (p.error) throw new Error(p.error);
        setProjetos(p.projetos || []);
      })
      .catch((e) => setErro(e.message || "Erro ao carregar os projetos."));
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
        <SemPermissao mensagem="Só Administrador e CISO cadastram projetos. Se precisar de um projeto que não está na lista, use “Solicitar inclusão” embaixo do campo Projeto nos cadastros." />
        <Footer />
      </>
    );
  }

  const lista = (projetos ?? []).filter((p) => mostrarInativos || p.ativo);
  const erroNovo = novo ? validarNomeProjeto(novo.nome) || (projetoComMesmoNome(normalizarNomeProjeto(novo.nome), projetos ?? []) ? "Já existe um projeto com esse nome." : null) : null;
  const erroEdicao = editando ? validarNomeProjeto(editando.nome) || (projetoComMesmoNome(normalizarNomeProjeto(editando.nome), projetos ?? [], editando.id) ? "Já existe um projeto com esse nome." : null) : null;

  return (
    <>
      <section className="content-block">
        <div className="container">
          <span className="eyebrow">Administração</span>
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-end", justifyContent: "space-between", gap: "1rem" }}>
            <div>
              <h1>Projetos</h1>
              <p className="lede">
                Projetos usados em riscos, ativos críticos e assessments. Quem não acha um projeto na lista pede a inclusão
                pelo próprio cadastro; os pedidos aparecem aqui. Projetos não são excluídos: desative para tirá-los das
                listas de cadastro sem perder o histórico.
              </p>
            </div>
            {!novo && <button className="btn-primary" onClick={() => { setNovo({ nome: "", descricao: "" }); setMsg(null); }}>+ Novo projeto</button>}
          </div>

          {msg && (
            <div className="dash-panel" style={{ marginTop: "1.25rem", borderLeft: `4px solid ${msg.ok ? "var(--success)" : "var(--danger)"}` }}>
              <div className="dash-panel-body">{msg.texto}</div>
            </div>
          )}
          {erro && <div className="error-banner" style={{ marginTop: "1.25rem" }}><span className="success-text">{erro}</span></div>}

          {novo && (
            <div className="dash-panel" style={{ marginTop: "1.25rem" }}>
              <div className="dash-panel-header">Novo projeto</div>
              <div className="dash-panel-body">
                <div className="form-field">
                  <label htmlFor="pjNome">Nome</label>
                  <input id="pjNome" value={novo.nome} maxLength={120} onChange={(e) => setNovo({ ...novo, nome: e.target.value })} />
                </div>
                <div className="form-field">
                  <label htmlFor="pjDesc">Descrição (opcional)</label>
                  <textarea id="pjDesc" rows={2} value={novo.descricao} onChange={(e) => setNovo({ ...novo, descricao: e.target.value })} />
                </div>
                {novo.nome && erroNovo && <p style={{ color: "var(--danger)", margin: "0 0 0.5rem" }}>{erroNovo}</p>}
                <div style={{ display: "flex", gap: "0.75rem" }}>
                  <button
                    className="btn-primary"
                    disabled={!!erroNovo || agindo}
                    onClick={async () => (await chamar("/api/projetos", "POST", novo, `Projeto "${normalizarNomeProjeto(novo.nome)}" cadastrado.`)) && setNovo(null)}
                  >
                    Cadastrar projeto
                  </button>
                  <button className="status-tag" onClick={() => setNovo(null)}>Cancelar</button>
                </div>
              </div>
            </div>
          )}

          <div style={{ marginTop: "1.25rem" }}>
            <ImportarCadastroCSV cadastro="projeto" onImportado={carregar} />
          </div>

          <PainelSolicitacoes cadastro="projeto" onDecidido={carregar} />

          <div className="dash-panel" style={{ marginTop: "1.5rem" }}>
            <div className="dash-panel-header">
              {lista.length} projeto{lista.length === 1 ? "" : "s"}
              <label style={{ marginLeft: "1rem", fontWeight: 400, fontSize: "0.85rem", display: "inline-flex", gap: "0.35rem", alignItems: "center" }}>
                <input type="checkbox" checked={mostrarInativos} onChange={(e) => setMostrarInativos(e.target.checked)} /> mostrar inativos
              </label>
            </div>
            <div className="dash-panel-body">
              {!projetos && !erro && <p className="text-muted" style={{ margin: 0 }}>Carregando...</p>}
              {projetos && (
                <div className="dash-table-scroll">
                  <table className="dash-table">
                    <thead>
                      <tr><th>Projeto</th><th>Situação</th><th style={{ textAlign: "right" }}>Riscos</th><th style={{ textAlign: "right" }}>Ativos</th><th style={{ textAlign: "right" }}>Assessments</th><th></th></tr>
                    </thead>
                    <tbody>
                      {lista.map((p) => (
                        <tr key={p.id} style={p.ativo ? undefined : { opacity: 0.6 }}>
                          <td style={{ whiteSpace: "normal", minWidth: "16rem" }}>
                            {editando?.id === p.id ? (
                              <div>
                                <input aria-label="Nome do projeto" value={editando.nome} maxLength={120} onChange={(e) => setEditando({ ...editando, nome: e.target.value })} style={{ width: "100%" }} />
                                <textarea aria-label="Descrição" rows={2} value={editando.descricao} onChange={(e) => setEditando({ ...editando, descricao: e.target.value })} style={{ width: "100%", marginTop: "0.35rem" }} placeholder="Descrição (opcional)" />
                                {erroEdicao && <div style={{ color: "var(--danger)", fontSize: "0.8rem" }}>{erroEdicao}</div>}
                              </div>
                            ) : (
                              <>
                                <strong>{p.nome}</strong>
                                {p.descricao && <div className="text-muted" style={{ fontSize: "0.8rem" }}>{p.descricao}</div>}
                              </>
                            )}
                          </td>
                          <td style={{ color: p.ativo ? "var(--success)" : "var(--text-muted)", fontWeight: 600 }}>{p.ativo ? "Ativo" : "Inativo"}</td>
                          <td style={{ textAlign: "right" }}>{p.riscos}</td>
                          <td style={{ textAlign: "right" }}>{p.ativos_criticos}</td>
                          <td style={{ textAlign: "right" }}>{p.assessments}</td>
                          <td style={{ whiteSpace: "nowrap", textAlign: "right" }}>
                            {editando?.id === p.id ? (
                              <>
                                <button
                                  className="btn-primary"
                                  disabled={!!erroEdicao || agindo}
                                  onClick={async () => (await chamar(`/api/projetos/${p.id}`, "PATCH", { nome: editando.nome, descricao: editando.descricao }, "Projeto atualizado.")) && setEditando(null)}
                                >
                                  Salvar
                                </button>{" "}
                                <button className="status-tag" onClick={() => setEditando(null)}>Cancelar</button>
                              </>
                            ) : (
                              <>
                                <button className="status-tag" onClick={() => setEditando({ id: p.id, nome: p.nome, descricao: p.descricao ?? "" })}>Editar</button>{" "}
                                <button
                                  className="status-tag"
                                  disabled={agindo}
                                  onClick={() => chamar(`/api/projetos/${p.id}`, "PATCH", { ativo: !p.ativo }, p.ativo ? `"${p.nome}" desativado: some das listas de cadastro.` : `"${p.nome}" reativado.`)}
                                >
                                  {p.ativo ? "Desativar" : "Reativar"}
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
