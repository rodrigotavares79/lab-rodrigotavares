"use client";

import { useCallback, useEffect, useState } from "react";
import Footer from "@/components/Footer";
import { usePerfilRiscos, SemPermissao } from "@/components/riscos/PermissoesRiscos";
import PainelSolicitacoes from "@/components/riscos/PainelSolicitacoes";
import ImportarCadastroCSV from "@/components/riscos/ImportarCadastroCSV";
import { TIPOS_LOCALIDADE, UFS, chaveNome, validarLocalidade } from "@/lib/estruturaRegras";

// B30 · Administração → Localidades: onde o risco acontece (sede, escola,
// clube, unidade de negócio, data center...). Localidade não se exclui;
// desativada, sai das listas de cadastro.

type Localidade = { id: number; nome: string; tipo: string; cidade: string | null; uf: string | null; ativo: boolean; riscos: number; ativos_criticos: number; assessments: number };
type Form = { id?: number; nome: string; tipo: string; cidade: string; uf: string };

export default function Localidades() {
  const perfil = usePerfilRiscos();
  const [lista, setLista] = useState<Localidade[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [agindo, setAgindo] = useState(false);
  const [tipo, setTipo] = useState("");
  const [busca, setBusca] = useState("");
  const [mostrarInativas, setMostrarInativas] = useState(false);

  const carregar = useCallback(() => {
    fetch("/api/localidades")
      .then((r) => r.json())
      .then((d) => {
        if (d.error) throw new Error(d.error);
        setLista(d.localidades || []);
      })
      .catch((e) => setErro(e.message || "Erro ao carregar as localidades."));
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
        <SemPermissao mensagem="Só Administrador e CISO cadastram localidades. Se precisar de uma localidade que não está na lista, use “Solicitar inclusão” embaixo do campo Localidade nos cadastros." />
        <Footer />
      </>
    );
  }

  const todas = lista ?? [];
  const termo = busca.trim().toLowerCase();
  const visiveis = todas.filter(
    (l) => (mostrarInativas || l.ativo) && (!tipo || l.tipo === tipo) && (!termo || `${l.nome} ${l.cidade ?? ""}`.toLowerCase().includes(termo))
  );
  const duplicada = form ? todas.find((l) => l.id !== form.id && chaveNome(l.nome) === chaveNome(form.nome)) : undefined;
  const erroForm = form ? validarLocalidade(form) || (duplicada ? `Já existe a localidade "${duplicada.nome}".` : null) : null;

  return (
    <>
      <section className="content-block">
        <div className="container">
          <span className="eyebrow">Administração</span>
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-end", justifyContent: "space-between", gap: "1rem" }}>
            <div>
              <h1>Localidades</h1>
              <p className="lede">
                Onde o risco acontece: sede, escolas, clubes, unidades de negócio, data centers. A localidade é opcional no
                risco: sem ela, o risco vale para a organização toda.
              </p>
            </div>
            {!form && <button className="btn-primary" onClick={() => { setForm({ nome: "", tipo: "", cidade: "", uf: "" }); setMsg(null); }}>+ Nova localidade</button>}
          </div>

          {msg && (
            <div className="dash-panel" style={{ marginTop: "1.25rem", borderLeft: `4px solid ${msg.ok ? "var(--success)" : "var(--danger)"}` }}>
              <div className="dash-panel-body">{msg.texto}</div>
            </div>
          )}
          {erro && <div className="error-banner" style={{ marginTop: "1.25rem" }}><span className="success-text">{erro}</span></div>}

          {form && (
            <div className="dash-panel" style={{ marginTop: "1.25rem" }}>
              <div className="dash-panel-header">{form.id ? `Editar ${form.nome}` : "Nova localidade"}</div>
              <div className="dash-panel-body">
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(11rem, 1fr))", gap: "0 1rem" }}>
                  <div className="form-field" style={{ gridColumn: "span 2" }}>
                    <label htmlFor="lcNome">Nome</label>
                    <input id="lcNome" value={form.nome} maxLength={120} onChange={(e) => setForm({ ...form, nome: e.target.value })} placeholder="Ex.: Escola Técnica de Contagem" />
                  </div>
                  <div className="form-field">
                    <label htmlFor="lcTipo">Tipo</label>
                    <select id="lcTipo" value={form.tipo} onChange={(e) => setForm({ ...form, tipo: e.target.value })}>
                      <option value="">Selecione</option>
                      {TIPOS_LOCALIDADE.map((t) => <option key={t}>{t}</option>)}
                    </select>
                  </div>
                  <div className="form-field">
                    <label htmlFor="lcCidade">Cidade</label>
                    <input id="lcCidade" value={form.cidade} maxLength={80} onChange={(e) => setForm({ ...form, cidade: e.target.value })} />
                  </div>
                  <div className="form-field">
                    <label htmlFor="lcUf">UF</label>
                    <select id="lcUf" value={form.uf} onChange={(e) => setForm({ ...form, uf: e.target.value })}>
                      <option value="">—</option>
                      {UFS.map((u) => <option key={u}>{u}</option>)}
                    </select>
                  </div>
                </div>
                {form.nome && erroForm && <p style={{ color: "var(--danger)", margin: "0 0 0.5rem" }}>{erroForm}</p>}
                <div style={{ display: "flex", gap: "0.75rem" }}>
                  <button
                    className="btn-primary"
                    disabled={!!erroForm || agindo}
                    onClick={async () => {
                      const corpo = { nome: form.nome, tipo: form.tipo, cidade: form.cidade, uf: form.uf };
                      const ok = form.id
                        ? await chamar(`/api/localidades/${form.id}`, "PATCH", corpo, "Localidade atualizada.")
                        : await chamar("/api/localidades", "POST", corpo, `Localidade "${form.nome.trim()}" cadastrada.`);
                      if (ok) setForm(null);
                    }}
                  >
                    {form.id ? "Salvar" : "Cadastrar localidade"}
                  </button>
                  <button className="status-tag" onClick={() => setForm(null)}>Cancelar</button>
                </div>
              </div>
            </div>
          )}

          <div style={{ marginTop: "1.25rem" }}>
            <ImportarCadastroCSV cadastro="localidade" onImportado={carregar} />
          </div>

          {perfil.carregado && <PainelSolicitacoes cadastro="localidade" onDecidido={carregar} />}

          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.75rem", alignItems: "center", marginTop: "1.5rem" }}>
            <select aria-label="Filtrar por tipo" value={tipo} onChange={(e) => setTipo(e.target.value)} style={{ minHeight: "2.5rem" }}>
              <option value="">Todos os tipos</option>
              {TIPOS_LOCALIDADE.map((t) => <option key={t}>{t}</option>)}
            </select>
            <input type="search" aria-label="Buscar localidade" placeholder="Buscar por nome ou cidade" value={busca} onChange={(e) => setBusca(e.target.value)} style={{ minHeight: "2.5rem", flex: "1 1 14rem", maxWidth: "22rem" }} />
            <label style={{ display: "inline-flex", gap: "0.35rem", alignItems: "center", fontSize: "0.9rem" }}>
              <input type="checkbox" checked={mostrarInativas} onChange={(e) => setMostrarInativas(e.target.checked)} /> mostrar inativas
            </label>
          </div>

          <div className="dash-panel" style={{ marginTop: "1rem" }}>
            <div className="dash-panel-header">{visiveis.length} localidade{visiveis.length === 1 ? "" : "s"}</div>
            <div className="dash-panel-body">
              {!lista && !erro && <p className="text-muted" style={{ margin: 0 }}>Carregando...</p>}
              {lista && visiveis.length === 0 && <p className="text-muted" style={{ margin: 0 }}>{todas.length ? "Nenhuma localidade neste filtro." : "Nenhuma localidade cadastrada ainda."}</p>}
              {visiveis.length > 0 && (
                <div className="dash-table-scroll">
                  <table className="dash-table">
                    <thead>
                      <tr><th>Localidade</th><th>Tipo</th><th>Cidade</th><th style={{ textAlign: "right" }}>Riscos</th><th style={{ textAlign: "right" }}>Ativos</th><th style={{ textAlign: "right" }}>Assessments</th><th></th></tr>
                    </thead>
                    <tbody>
                      {visiveis.map((l) => (
                        <tr key={l.id} style={l.ativo ? undefined : { opacity: 0.55 }}>
                          <td style={{ whiteSpace: "normal", minWidth: "14rem" }}><strong>{l.nome}</strong>{!l.ativo && <span className="text-muted"> · inativa</span>}</td>
                          <td>{l.tipo}</td>
                          <td>{l.cidade ? `${l.cidade}${l.uf ? `/${l.uf}` : ""}` : <span className="text-muted">—</span>}</td>
                          <td style={{ textAlign: "right" }}>{l.riscos}</td>
                          <td style={{ textAlign: "right" }}>{l.ativos_criticos}</td>
                          <td style={{ textAlign: "right" }}>{l.assessments}</td>
                          <td style={{ whiteSpace: "nowrap", textAlign: "right" }}>
                            <button className="status-tag" onClick={() => setForm({ id: l.id, nome: l.nome, tipo: l.tipo, cidade: l.cidade ?? "", uf: l.uf ?? "" })}>Editar</button>{" "}
                            <button className="status-tag" disabled={agindo} onClick={() => chamar(`/api/localidades/${l.id}`, "PATCH", { ativo: !l.ativo }, l.ativo ? `"${l.nome}" desativada.` : `"${l.nome}" reativada.`)}>
                              {l.ativo ? "Desativar" : "Reativar"}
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
