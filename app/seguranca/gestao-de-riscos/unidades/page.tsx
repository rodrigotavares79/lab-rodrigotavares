"use client";

import { useCallback, useEffect, useState } from "react";
import Footer from "@/components/Footer";
import { usePerfilRiscos, SemPermissao } from "@/components/riscos/PermissoesRiscos";
import PainelSolicitacoes from "@/components/riscos/PainelSolicitacoes";
import ImportarCadastroCSV from "@/components/riscos/ImportarCadastroCSV";
import { NIVEIS_UNIDADE, arvoreOrdenada, paiObrigatorio, podeSerMae, type NivelUnidade, caminhoUnidade, podeDesativarUnidade, validarUnidade, type Unidade } from "@/lib/estruturaRegras";

// B30 · Administração → Unidades organizacionais: a estrutura Diretoria ->
// Gerência -> Área a que riscos, ativos críticos e assessments pertencem.
// Unidade não se exclui; desativada, sai das listas de cadastro.

type Linha = Unidade & { responsavel_nome: string | null; responsavel_email: string | null; riscos: number; ativos_criticos: number; assessments: number };
type Form = { id?: number; nome: string; sigla: string; nivel: string; paiId: string; responsavelNome: string; responsavelEmail: string };

const VAZIO: Form = { nome: "", sigla: "", nivel: "Gerência", paiId: "", responsavelNome: "", responsavelEmail: "" };
const COR_NIVEL: Record<string, string> = { Diretoria: "var(--accent)", Gerência: "var(--text)", Área: "var(--text-muted)" };

export default function Unidades() {
  const perfil = usePerfilRiscos();
  const [unidades, setUnidades] = useState<Linha[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [agindo, setAgindo] = useState(false);
  const [mostrarInativas, setMostrarInativas] = useState(false);

  const carregar = useCallback(() => {
    fetch("/api/unidades")
      .then((r) => r.json())
      .then((d) => {
        if (d.error) throw new Error(d.error);
        setUnidades(d.unidades || []);
      })
      .catch((e) => setErro(e.message || "Erro ao carregar as unidades."));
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
        <SemPermissao mensagem="Só Administrador e CISO cadastram unidades. Se precisar de uma unidade que não está na lista, use “Solicitar inclusão” embaixo do campo Unidade nos cadastros." />
        <Footer />
      </>
    );
  }

  const todas = unidades ?? [];
  const arvore = arvoreOrdenada(todas).filter((u) => mostrarInativas || u.ativo);
  const erroForm = form ? validarUnidade({ id: form.id, nome: form.nome, nivel: form.nivel, paiId: form.paiId || null }, todas) : null;
  const paisPossiveis = form ? arvoreOrdenada(todas).filter((u) => u.ativo && podeSerMae(u.nivel, form.nivel as NivelUnidade) && u.id !== form.id) : [];
  const contagem = NIVEIS_UNIDADE.map((n) => [n, todas.filter((u) => u.ativo && u.nivel === n).length] as const).filter(([, q]) => q > 0);

  return (
    <>
      <section className="content-block">
        <div className="container">
          <span className="eyebrow">Administração</span>
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-end", justifyContent: "space-between", gap: "1rem" }}>
            <div>
              <h1>Unidades organizacionais</h1>
              <p className="lede">
                Quem responde pelo risco, da Presidência às gerências e áreas. Riscos, ativos críticos e assessments ficam em
                qualquer nível, e os relatórios de uma unidade somam as que estão abaixo dela.
                {unidades && contagem.length > 0 && ` Hoje, ativas: ${contagem.map(([n, q]) => `${q} ${n}`).join(" · ")}.`}
              </p>
            </div>
            {!form && <button className="btn-primary" onClick={() => { setForm({ ...VAZIO }); setMsg(null); }}>+ Nova unidade</button>}
          </div>

          {msg && (
            <div className="dash-panel" style={{ marginTop: "1.25rem", borderLeft: `4px solid ${msg.ok ? "var(--success)" : "var(--danger)"}` }}>
              <div className="dash-panel-body">{msg.texto}</div>
            </div>
          )}
          {erro && <div className="error-banner" style={{ marginTop: "1.25rem" }}><span className="success-text">{erro}</span></div>}

          {form && (
            <div className="dash-panel" style={{ marginTop: "1.25rem" }}>
              <div className="dash-panel-header">{form.id ? `Editar ${form.nome}` : "Nova unidade"}</div>
              <div className="dash-panel-body">
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(13rem, 1fr))", gap: "0 1rem" }}>
                  <div className="form-field">
                    <label htmlFor="unNivel">Nível</label>
                    <select id="unNivel" value={form.nivel} disabled={!!form.id} onChange={(e) => setForm({ ...form, nivel: e.target.value, paiId: "" })}>
                      {NIVEIS_UNIDADE.map((n) => <option key={n}>{n}</option>)}
                    </select>
                    {form.id && <span className="field-helper">O nível não muda; para isso, cadastre outra unidade.</span>}
                  </div>
                  {form.nivel !== "Presidência" && (
                    <div className="form-field">
                      <label htmlFor="unPai">Pertence a</label>
                      <select id="unPai" value={form.paiId} onChange={(e) => setForm({ ...form, paiId: e.target.value })}>
                        <option value="">{paiObrigatorio(form.nivel as NivelUnidade) ? "Selecione" : "Nenhuma (topo da estrutura)"}</option>
                        {paisPossiveis.map((u) => <option key={u.id} value={u.id}>{caminhoUnidade(u.id, todas)}</option>)}
                      </select>
                    </div>
                  )}
                  <div className="form-field">
                    <label htmlFor="unNome">Nome</label>
                    <input id="unNome" value={form.nome} maxLength={120} onChange={(e) => setForm({ ...form, nome: e.target.value })} />
                  </div>
                  <div className="form-field">
                    <label htmlFor="unSigla">Sigla (opcional)</label>
                    <input id="unSigla" value={form.sigla} maxLength={20} onChange={(e) => setForm({ ...form, sigla: e.target.value })} placeholder="Ex.: GINF" />
                  </div>
                  <div className="form-field">
                    <label htmlFor="unResp">Responsável (opcional)</label>
                    <input id="unResp" value={form.responsavelNome} maxLength={120} onChange={(e) => setForm({ ...form, responsavelNome: e.target.value })} placeholder="Nome do gestor" />
                  </div>
                  <div className="form-field">
                    <label htmlFor="unRespEmail">E-mail do responsável (opcional)</label>
                    <input id="unRespEmail" type="email" value={form.responsavelEmail} maxLength={200} onChange={(e) => setForm({ ...form, responsavelEmail: e.target.value })} />
                  </div>
                </div>
                {form.nome && erroForm && <p style={{ color: "var(--danger)", margin: "0 0 0.5rem" }}>{erroForm}</p>}
                <div style={{ display: "flex", gap: "0.75rem" }}>
                  <button
                    className="btn-primary"
                    disabled={!!erroForm || agindo}
                    onClick={async () => {
                      const corpo = { nome: form.nome, sigla: form.sigla, nivel: form.nivel, paiId: form.paiId || null, responsavelNome: form.responsavelNome, responsavelEmail: form.responsavelEmail };
                      const ok = form.id
                        ? await chamar(`/api/unidades/${form.id}`, "PATCH", corpo, "Unidade atualizada.")
                        : await chamar("/api/unidades", "POST", corpo, `${form.nivel} "${form.nome.trim()}" cadastrada.`);
                      if (ok) setForm(null);
                    }}
                  >
                    {form.id ? "Salvar" : "Cadastrar unidade"}
                  </button>
                  <button className="status-tag" onClick={() => setForm(null)}>Cancelar</button>
                </div>
              </div>
            </div>
          )}

          <div style={{ marginTop: "1.25rem" }}>
            <ImportarCadastroCSV cadastro="unidade" onImportado={carregar} />
          </div>

          {perfil.carregado && <PainelSolicitacoes cadastro="unidade" unidades={todas} onDecidido={carregar} />}

          <div className="dash-panel" style={{ marginTop: "1.5rem" }}>
            <div className="dash-panel-header">
              Estrutura
              <label style={{ marginLeft: "1rem", fontWeight: 400, fontSize: "0.85rem", display: "inline-flex", gap: "0.35rem", alignItems: "center" }}>
                <input type="checkbox" checked={mostrarInativas} onChange={(e) => setMostrarInativas(e.target.checked)} /> mostrar inativas
              </label>
            </div>
            <div className="dash-panel-body">
              {!unidades && !erro && <p className="text-muted" style={{ margin: 0 }}>Carregando...</p>}
              {unidades && arvore.length === 0 && (
                <p className="text-muted" style={{ margin: 0 }}>Nenhuma unidade cadastrada. Comece pelas diretorias e desça para gerências e áreas.</p>
              )}
              {arvore.length > 0 && (
                <div className="dash-table-scroll">
                  <table className="dash-table">
                    <thead>
                      <tr><th>Unidade</th><th>Responsável</th><th style={{ textAlign: "right" }}>Riscos</th><th style={{ textAlign: "right" }}>Ativos</th><th style={{ textAlign: "right" }}>Assessments</th><th></th></tr>
                    </thead>
                    <tbody>
                      {arvore.map((u) => (
                        <tr key={u.id} style={u.ativo ? undefined : { opacity: 0.55 }}>
                          <td style={{ whiteSpace: "normal", minWidth: "18rem", paddingLeft: `${0.75 + u.profundidade * 1.5}rem` }}>
                            {u.profundidade > 0 && <span className="text-muted" aria-hidden>└ </span>}
                            <strong style={{ color: COR_NIVEL[u.nivel] }}>{u.nome}</strong>
                            {u.sigla && <span className="text-muted"> ({u.sigla})</span>}
                            <div className="text-muted" style={{ fontSize: "0.75rem" }}>{u.nivel}{u.ativo ? "" : " · inativa"}</div>
                          </td>
                          <td style={{ whiteSpace: "normal" }}>
                            {u.responsavel_nome || <span className="text-muted">—</span>}
                            {u.responsavel_email && <div className="text-muted" style={{ fontSize: "0.75rem" }}>{u.responsavel_email}</div>}
                          </td>
                          <td style={{ textAlign: "right" }}>{u.riscos}</td>
                          <td style={{ textAlign: "right" }}>{u.ativos_criticos}</td>
                          <td style={{ textAlign: "right" }}>{u.assessments}</td>
                          <td style={{ whiteSpace: "nowrap", textAlign: "right" }}>
                            <button
                              className="status-tag"
                              onClick={() => setForm({ id: u.id, nome: u.nome, sigla: u.sigla ?? "", nivel: u.nivel, paiId: u.pai_id ? String(u.pai_id) : "", responsavelNome: u.responsavel_nome ?? "", responsavelEmail: u.responsavel_email ?? "" })}
                            >
                              Editar
                            </button>{" "}
                            <button
                              className="status-tag"
                              disabled={agindo}
                              title={u.ativo ? podeDesativarUnidade(u.id, todas) ?? "" : ""}
                              onClick={() => chamar(`/api/unidades/${u.id}`, "PATCH", { ativo: !u.ativo }, u.ativo ? `"${u.nome}" desativada.` : `"${u.nome}" reativada.`)}
                            >
                              {u.ativo ? "Desativar" : "Reativar"}
                            </button>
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
