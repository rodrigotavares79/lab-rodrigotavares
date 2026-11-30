"use client";

import { useCallback, useEffect, useState } from "react";
import { usePerfilRiscos } from "@/components/riscos/PermissoesRiscos";
import { NIVEIS_UNIDADE, TIPOS_LOCALIDADE, arvoreOrdenada, podeSerMae, type NivelUnidade, UFS, caminhoUnidade, type CadastroSolicitavel, type Unidade } from "@/lib/estruturaRegras";

// B29/B30 · Pedidos de inclusão pendentes e decididos de um cadastro
// (projeto, unidade ou localidade), nas telas de Administração. Aprovar cria
// o registro com os dados do pedido, que quem decide pode ajustar; se já
// existir um igual, oferece apontar para ele.

type Solicitacao = {
  id: number;
  cadastro: CadastroSolicitavel;
  nome: string;
  justificativa: string;
  nivel: string | null;
  pai_id: number | null;
  pai_nome: string | null;
  tipo_localidade: string | null;
  cidade: string | null;
  uf: string | null;
  situacao: "Pendente" | "Aprovada" | "Recusada";
  solicitado_por_email: string;
  solicitado_por_nome: string | null;
  solicitado_em: string;
  decidido_por_nome: string | null;
  decidido_em: string | null;
  motivo_recusa: string | null;
  projeto_nome: string | null;
  unidade_nome: string | null;
  localidade_nome: string | null;
};

type Rascunho = { id: number; tipo: "Aprovada" | "Recusada"; motivo: string; nome: string; nivel: string; paiId: string; sigla: string; tipoLocalidade: string; cidade: string; uf: string; existenteId?: number; aviso?: string };

const dataBr = (d: string | null) => (d ? new Date(d).toLocaleDateString("pt-BR") : "—");

export default function PainelSolicitacoes({ cadastro, unidades = [], onDecidido }: { cadastro: CadastroSolicitavel; unidades?: Unidade[]; onDecidido?: () => void }) {
  const perfil = usePerfilRiscos();
  const [lista, setLista] = useState<Solicitacao[]>([]);
  const [rascunho, setRascunho] = useState<Rascunho | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null);
  const [agindo, setAgindo] = useState(false);

  const carregar = useCallback(() => {
    fetch(`/api/solicitacoes-cadastro?cadastro=${cadastro}`)
      .then((r) => r.json())
      .then((d) => setLista(d.solicitacoes || []))
      .catch(() => setLista([]));
  }, [cadastro]);
  useEffect(carregar, [carregar]);

  async function decidir(r: Rascunho, apontar = false) {
    setAgindo(true);
    setMsg(null);
    const corpo =
      r.tipo === "Recusada"
        ? { decisao: "Recusada", motivo: r.motivo }
        : apontar && r.existenteId
          ? { decisao: "Aprovada", existenteId: r.existenteId }
          : { decisao: "Aprovada", nome: r.nome, nivel: r.nivel, paiId: r.paiId || null, sigla: r.sigla, tipo: r.tipoLocalidade, cidade: r.cidade, uf: r.uf };
    try {
      const res = await fetch(`/api/solicitacoes-cadastro/${r.id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
      const d = await res.json();
      if (!res.ok) {
        if (d.existenteId) {
          setRascunho({ ...r, existenteId: d.existenteId, aviso: d.error });
          return;
        }
        throw new Error(d.error);
      }
      setMsg({ ok: true, texto: r.tipo === "Recusada" ? "Pedido recusado." : "Pedido aprovado; o cadastro já aparece nas listas." });
      setRascunho(null);
      carregar();
      onDecidido?.();
    } catch (e: any) {
      setMsg({ ok: false, texto: e.message || "Não foi possível decidir." });
    } finally {
      setAgindo(false);
    }
  }

  const pendentes = lista.filter((s) => s.situacao === "Pendente");
  const decididas = lista.filter((s) => s.situacao !== "Pendente").slice(0, 10);
  const nomeRegistro = (s: Solicitacao) => s.projeto_nome || s.unidade_nome || s.localidade_nome;
  const paisPossiveis = (nivel: string) => arvoreOrdenada(unidades).filter((u) => u.ativo && podeSerMae(u.nivel, nivel as NivelUnidade));

  return (
    <>
      <div className="dash-panel" style={{ marginTop: "1.5rem", borderLeft: pendentes.length ? "4px solid var(--warning)" : undefined }}>
        <div className="dash-panel-header">Pedidos de inclusão pendentes ({pendentes.length})</div>
        <div className="dash-panel-body">
          {msg && <p style={{ marginTop: 0, color: msg.ok ? "var(--success)" : "var(--danger)" }}>{msg.texto}</p>}
          {pendentes.length === 0 ? (
            <p className="text-muted" style={{ margin: 0 }}>Nenhum pedido aguardando decisão.</p>
          ) : (
            <div style={{ display: "grid", gap: "0.75rem" }}>
              {pendentes.map((s) => {
                const proprio = s.solicitado_por_email.toLowerCase() === perfil.email.toLowerCase();
                const r = rascunho?.id === s.id ? rascunho : null;
                return (
                  <div key={s.id} style={{ border: "1px solid var(--border)", borderRadius: 10, padding: "0.75rem 1rem" }}>
                    <strong>{s.nome}</strong>
                    {s.cadastro === "unidade" && s.nivel && (
                      <span className="text-muted"> · {s.nivel}{s.pai_id ? ` em ${caminhoUnidade(s.pai_id, unidades) || s.pai_nome}` : ""}</span>
                    )}
                    {s.cadastro === "localidade" && (s.tipo_localidade || s.cidade) && (
                      <span className="text-muted"> · {[s.tipo_localidade, [s.cidade, s.uf].filter(Boolean).join("/")].filter(Boolean).join(" · ")}</span>
                    )}
                    <div className="text-muted" style={{ fontSize: "0.8rem" }}>Pedido por {s.solicitado_por_nome || s.solicitado_por_email} em {dataBr(s.solicitado_em)}</div>
                    <p style={{ margin: "0.35rem 0" }}>{s.justificativa}</p>
                    {proprio ? (
                      <p className="text-muted" style={{ margin: 0, fontSize: "0.85rem" }}>Você fez este pedido; outro Administrador ou CISO decide.</p>
                    ) : r ? (
                      <div>
                        {r.aviso && (
                          <p style={{ color: "var(--warning-text)", margin: "0 0 0.5rem" }}>
                            {r.aviso}{" "}
                            <button className="status-tag" disabled={agindo} onClick={() => decidir(r, true)}>Aprovar apontando para o existente</button>
                          </p>
                        )}
                        {r.tipo === "Aprovada" && (
                          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(11rem, 1fr))", gap: "0 0.75rem" }}>
                            <div className="form-field">
                              <label htmlFor={`sn-${s.id}`}>Nome</label>
                              <input id={`sn-${s.id}`} value={r.nome} maxLength={120} onChange={(e) => setRascunho({ ...r, nome: e.target.value, aviso: undefined })} />
                            </div>
                            {cadastro === "unidade" && (
                              <>
                                <div className="form-field">
                                  <label htmlFor={`sv-${s.id}`}>Nível</label>
                                  <select id={`sv-${s.id}`} value={r.nivel} onChange={(e) => setRascunho({ ...r, nivel: e.target.value, paiId: "" })}>
                                    {NIVEIS_UNIDADE.map((n) => <option key={n}>{n}</option>)}
                                  </select>
                                </div>
                                {r.nivel !== "Presidência" && (
                                  <div className="form-field">
                                    <label htmlFor={`sp-${s.id}`}>Pertence a</label>
                                    <select id={`sp-${s.id}`} value={r.paiId} onChange={(e) => setRascunho({ ...r, paiId: e.target.value })}>
                                      <option value="">Selecione</option>
                                      {paisPossiveis(r.nivel).map((u) => <option key={u.id} value={u.id}>{caminhoUnidade(u.id, unidades)}</option>)}
                                    </select>
                                  </div>
                                )}
                                <div className="form-field">
                                  <label htmlFor={`ss-${s.id}`}>Sigla (opcional)</label>
                                  <input id={`ss-${s.id}`} value={r.sigla} maxLength={20} onChange={(e) => setRascunho({ ...r, sigla: e.target.value })} />
                                </div>
                              </>
                            )}
                            {cadastro === "localidade" && (
                              <>
                                <div className="form-field">
                                  <label htmlFor={`st-${s.id}`}>Tipo</label>
                                  <select id={`st-${s.id}`} value={r.tipoLocalidade} onChange={(e) => setRascunho({ ...r, tipoLocalidade: e.target.value })}>
                                    <option value="">Selecione</option>
                                    {TIPOS_LOCALIDADE.map((t) => <option key={t}>{t}</option>)}
                                  </select>
                                </div>
                                <div className="form-field">
                                  <label htmlFor={`sc-${s.id}`}>Cidade</label>
                                  <input id={`sc-${s.id}`} value={r.cidade} maxLength={80} onChange={(e) => setRascunho({ ...r, cidade: e.target.value })} />
                                </div>
                                <div className="form-field">
                                  <label htmlFor={`su-${s.id}`}>UF</label>
                                  <select id={`su-${s.id}`} value={r.uf} onChange={(e) => setRascunho({ ...r, uf: e.target.value })}>
                                    <option value="">—</option>
                                    {UFS.map((u) => <option key={u}>{u}</option>)}
                                  </select>
                                </div>
                              </>
                            )}
                          </div>
                        )}
                        {r.tipo === "Recusada" && (
                          <div className="form-field">
                            <label htmlFor={`sm-${s.id}`}>Motivo da recusa</label>
                            <textarea id={`sm-${s.id}`} rows={2} value={r.motivo} onChange={(e) => setRascunho({ ...r, motivo: e.target.value })} />
                          </div>
                        )}
                        <div style={{ display: "flex", gap: "0.5rem" }}>
                          <button className="btn-primary" disabled={agindo || (r.tipo === "Recusada" && r.motivo.trim().length < 5)} onClick={() => decidir(r)}>
                            Confirmar {r.tipo === "Recusada" ? "recusa" : "aprovação"}
                          </button>
                          <button className="status-tag" onClick={() => setRascunho(null)}>Cancelar</button>
                        </div>
                      </div>
                    ) : (
                      <div style={{ display: "flex", gap: "0.5rem", marginTop: "0.25rem" }}>
                        {(["Aprovada", "Recusada"] as const).map((t) => (
                          <button
                            key={t}
                            className={t === "Aprovada" ? "btn-primary" : "status-tag"}
                            onClick={() =>
                              setRascunho({
                                id: s.id, tipo: t, motivo: "", nome: s.nome, nivel: s.nivel || "Área", paiId: s.pai_id ? String(s.pai_id) : "",
                                sigla: "", tipoLocalidade: s.tipo_localidade || "", cidade: s.cidade || "", uf: s.uf || "",
                              })
                            }
                          >
                            {t === "Aprovada" ? "Aprovar" : "Recusar"}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
      {decididas.length > 0 && (
        <details style={{ marginTop: "1rem" }}>
          <summary style={{ cursor: "pointer", fontWeight: 600 }}>Pedidos decididos (últimos {decididas.length})</summary>
          <ul style={{ margin: "0.5rem 0 0", paddingLeft: "1.1rem", fontSize: "0.9rem" }}>
            {decididas.map((s) => (
              <li key={s.id}>
                <strong>{s.nome}</strong>, por {s.solicitado_por_nome || s.solicitado_por_email}:{" "}
                <span style={{ color: s.situacao === "Aprovada" ? "var(--success)" : "var(--danger)" }}>{s.situacao.toLowerCase()}</span>
                {s.situacao === "Aprovada" && nomeRegistro(s) && nomeRegistro(s) !== s.nome && ` como “${nomeRegistro(s)}”`}
                {s.situacao === "Recusada" && s.motivo_recusa && ` (${s.motivo_recusa})`} · {s.decidido_por_nome} em {dataBr(s.decidido_em)}
              </li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
}
