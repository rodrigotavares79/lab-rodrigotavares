"use client";

import { useCallback, useEffect, useState } from "react";
import { usePerfilRiscos } from "@/components/riscos/PermissoesRiscos";
import {
  NIVEIS_UNIDADE,
  arvoreOrdenada,
  podeSerMae,
  type NivelUnidade,
  ROTULO_CADASTRO,
  TIPOS_LOCALIDADE,
  UFS,
  caminhoUnidade,
  validarSolicitacaoCadastro,
  type CadastroSolicitavel,
  type Unidade,
} from "@/lib/estruturaRegras";

// B29/B30 · Fica embaixo de toda lista de projeto, unidade ou localidade
// usada em cadastro. Quem não acha o item pede a inclusão aqui; quem
// administra vai direto à tela do cadastro. Mostra os pedidos do próprio
// usuário, para ele acompanhar a decisão.

type Solicitacao = { id: number; nome: string; situacao: string; motivo_recusa: string | null; solicitado_por_email: string; projeto_nome: string | null; unidade_nome: string | null; localidade_nome: string | null };

const BASE = "/seguranca/gestao-de-riscos";
const TELA: Record<CadastroSolicitavel, string> = { projeto: "projetos", unidade: "unidades", localidade: "localidades" };

export default function SolicitarCadastro({ cadastro }: { cadastro: CadastroSolicitavel }) {
  const perfil = usePerfilRiscos();
  const [aberto, setAberto] = useState(false);
  const [f, setF] = useState({ nome: "", justificativa: "", nivel: "Área", paiId: "", tipoLocalidade: "", cidade: "", uf: "" });
  const [unidades, setUnidades] = useState<Unidade[]>([]);
  const [enviando, setEnviando] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null);
  const [minhas, setMinhas] = useState<Solicitacao[]>([]);
  const rotulo = ROTULO_CADASTRO[cadastro];

  const carregar = useCallback(() => {
    fetch(`/api/solicitacoes-cadastro?cadastro=${cadastro}`)
      .then((r) => r.json())
      .then((d) => setMinhas((d.solicitacoes || []).filter((s: Solicitacao) => s.solicitado_por_email?.toLowerCase() === (d.email || "").toLowerCase()).slice(0, 5)))
      .catch(() => setMinhas([]));
  }, [cadastro]);
  useEffect(() => {
    if (perfil.carregado && perfil.permissoes.editarRiscos) carregar();
  }, [perfil.carregado, perfil.permissoes.editarRiscos, carregar]);

  if (!perfil.carregado || !perfil.permissoes.editarRiscos) return null;

  function abrir() {
    setAberto(true);
    setMsg(null);
    if (cadastro === "unidade" && unidades.length === 0) {
      fetch("/api/unidades?ativas=1").then((r) => r.json()).then((d) => setUnidades(d.unidades || [])).catch(() => setUnidades([]));
    }
  }

  const erro = validarSolicitacaoCadastro({ cadastro, ...f }, unidades);
  const semEnter = (e: React.KeyboardEvent) => e.key === "Enter" && e.preventDefault();

  async function enviar() {
    setEnviando(true);
    setMsg(null);
    try {
      const r = await fetch("/api/solicitacoes-cadastro", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ cadastro, ...f }) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      setMsg({ ok: true, texto: "Pedido enviado. Um Administrador ou CISO vai analisar; a decisão aparece aqui." });
      setF({ nome: "", justificativa: "", nivel: "Área", paiId: "", tipoLocalidade: "", cidade: "", uf: "" });
      setAberto(false);
      carregar();
    } catch (e: any) {
      setMsg({ ok: false, texto: e.message || "Não foi possível enviar o pedido." });
    } finally {
      setEnviando(false);
    }
  }

  const pais = arvoreOrdenada(unidades).filter((u) => u.ativo && podeSerMae(u.nivel, f.nivel as NivelUnidade));

  return (
    <div style={{ fontSize: "0.85rem", marginTop: "0.35rem" }}>
      {!aberto && (
        <span className="field-helper">
          Não encontrou {cadastro === "projeto" ? "o projeto" : `a ${rotulo}`}?{" "}
          {perfil.permissoes.gerirUsuarios ? (
            <a href={`${BASE}/${TELA[cadastro]}`} style={{ color: "var(--accent)" }}>Cadastre na Administração</a>
          ) : (
            <button type="button" onClick={abrir} style={{ background: "none", border: 0, padding: 0, color: "var(--accent)", cursor: "pointer", font: "inherit", textDecoration: "underline" }}>
              Solicitar inclusão
            </button>
          )}
        </span>
      )}
      {aberto && (
        <div style={{ border: "1px solid var(--border)", borderRadius: 8, padding: "0.75rem", marginTop: "0.25rem", background: "var(--surface)" }}>
          <div className="form-field" style={{ marginBottom: "0.5rem" }}>
            <label htmlFor={`sol-${cadastro}-nome`}>Nome {cadastro === "projeto" ? "do projeto" : `da ${rotulo}`}</label>
            <input id={`sol-${cadastro}-nome`} value={f.nome} maxLength={120} onChange={(e) => setF({ ...f, nome: e.target.value })} onKeyDown={semEnter} />
          </div>
          {cadastro === "unidade" && (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(10rem, 1fr))", gap: "0 0.75rem" }}>
              <div className="form-field" style={{ marginBottom: "0.5rem" }}>
                <label htmlFor="sol-nivel">Nível</label>
                <select id="sol-nivel" value={f.nivel} onChange={(e) => setF({ ...f, nivel: e.target.value, paiId: "" })}>
                  {NIVEIS_UNIDADE.map((n) => <option key={n}>{n}</option>)}
                </select>
              </div>
              {f.nivel !== "Presidência" && (
                <div className="form-field" style={{ marginBottom: "0.5rem" }}>
                  <label htmlFor="sol-pai">Pertence a</label>
                  <select id="sol-pai" value={f.paiId} onChange={(e) => setF({ ...f, paiId: e.target.value })}>
                    <option value="">Selecione</option>
                    {pais.map((u) => <option key={u.id} value={u.id}>{caminhoUnidade(u.id, unidades)}</option>)}
                  </select>
                </div>
              )}
            </div>
          )}
          {cadastro === "localidade" && (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(8rem, 1fr))", gap: "0 0.75rem" }}>
              <div className="form-field" style={{ marginBottom: "0.5rem" }}>
                <label htmlFor="sol-tipo">Tipo</label>
                <select id="sol-tipo" value={f.tipoLocalidade} onChange={(e) => setF({ ...f, tipoLocalidade: e.target.value })}>
                  <option value="">Selecione</option>
                  {TIPOS_LOCALIDADE.map((t) => <option key={t}>{t}</option>)}
                </select>
              </div>
              <div className="form-field" style={{ marginBottom: "0.5rem" }}>
                <label htmlFor="sol-cidade">Cidade</label>
                <input id="sol-cidade" value={f.cidade} maxLength={80} onChange={(e) => setF({ ...f, cidade: e.target.value })} onKeyDown={semEnter} />
              </div>
              <div className="form-field" style={{ marginBottom: "0.5rem" }}>
                <label htmlFor="sol-uf">UF</label>
                <select id="sol-uf" value={f.uf} onChange={(e) => setF({ ...f, uf: e.target.value })}>
                  <option value="">—</option>
                  {UFS.map((u) => <option key={u}>{u}</option>)}
                </select>
              </div>
            </div>
          )}
          <div className="form-field" style={{ marginBottom: "0.5rem" }}>
            <label htmlFor={`sol-${cadastro}-just`}>Para que é necessário</label>
            <textarea id={`sol-${cadastro}-just`} rows={2} value={f.justificativa} onChange={(e) => setF({ ...f, justificativa: e.target.value })} />
          </div>
          {(f.nome || f.justificativa) && erro && <p style={{ color: "var(--danger)", margin: "0 0 0.5rem" }}>{erro}</p>}
          <div style={{ display: "flex", gap: "0.5rem" }}>
            <button type="button" className="btn-primary" disabled={!!erro || enviando} onClick={enviar}>{enviando ? "Enviando..." : "Enviar pedido"}</button>
            <button type="button" className="status-tag" onClick={() => setAberto(false)}>Cancelar</button>
          </div>
        </div>
      )}
      {msg && <p style={{ margin: "0.35rem 0 0", color: msg.ok ? "var(--success)" : "var(--danger)" }}>{msg.texto}</p>}
      {minhas.length > 0 && (
        <ul style={{ margin: "0.35rem 0 0", paddingLeft: "1.1rem", color: "var(--text-muted)" }}>
          {minhas.map((s) => {
            const criado = s.projeto_nome || s.unidade_nome || s.localidade_nome;
            return (
              <li key={s.id}>
                {s.nome}:{" "}
                {s.situacao === "Pendente" && "aguardando análise"}
                {s.situacao === "Aprovada" && <span style={{ color: "var(--success)" }}>aprovado{criado && criado !== s.nome ? ` como "${criado}"` : ""}, já está na lista</span>}
                {s.situacao === "Recusada" && <span style={{ color: "var(--danger)" }}>recusado ({s.motivo_recusa})</span>}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
