"use client";

import { useEffect, useState } from "react";
import { SeletorLocalidade, SeletorUnidade } from "@/components/riscos/SeletoresEstrutura";

// B32 · Painel "Onde está o risco" na tela do risco: unidade organizacional
// (obrigatória), localidade e projeto (opcionais). Quem edita riscos altera.

type Props = {
  riscoId: number;
  unidadeId: number | null;
  unidadeCaminho: string | null;
  localidadeId: number | null;
  localidade: string | null;
  projetoId: number | null;
  projeto: string | null;
  podeEditar: boolean;
  onAtualizado: () => void;
};

const rotulo: React.CSSProperties = { fontSize: "0.72rem", textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--text-muted)", margin: 0 };

export default function EstruturaRisco(p: Props) {
  const [editando, setEditando] = useState(false);
  const [unidadeId, setUnidadeId] = useState("");
  const [localidadeId, setLocalidadeId] = useState("");
  const [projetoId, setProjetoId] = useState("");
  const [projetos, setProjetos] = useState<{ id: number; nome: string; ativo: boolean }[]>([]);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    if (!editando) return;
    fetch("/api/projetos").then((r) => r.json()).then((d) => setProjetos(d.projetos || [])).catch(() => setProjetos([]));
  }, [editando]);

  function abrir() {
    setUnidadeId(p.unidadeId ? String(p.unidadeId) : "");
    setLocalidadeId(p.localidadeId ? String(p.localidadeId) : "");
    setProjetoId(p.projetoId ? String(p.projetoId) : "");
    setErro(null);
    setEditando(true);
  }

  async function salvar() {
    if (!unidadeId) return setErro("Escolha a unidade organizacional.");
    setSalvando(true);
    setErro(null);
    try {
      const r = await fetch(`/api/riscos/${p.riscoId}/estrutura`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ unidadeId, localidadeId: localidadeId || null, projetoId: projetoId || null }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || "Não foi possível salvar.");
      setEditando(false);
      p.onAtualizado();
    } catch (e: any) {
      setErro(e.message);
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div className="dash-panel" id="estrutura">
      <div className="dash-panel-header" style={{ display: "flex", justifyContent: "space-between", gap: "1rem" }}>
        <span>Onde está o risco</span>
        {p.podeEditar && !editando && (
          <button type="button" onClick={abrir} style={{ background: "none", border: 0, padding: 0, color: "var(--accent)", cursor: "pointer", font: "inherit" }}>
            {p.unidadeId ? "Editar" : "Definir unidade"}
          </button>
        )}
      </div>
      <div className="dash-panel-body">
        {!editando ? (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(12rem, 1fr))", gap: "0.9rem" }}>
            <div>
              <p style={rotulo}>Unidade organizacional</p>
              <p style={{ margin: "0.2rem 0 0" }}>
                {p.unidadeCaminho || <span style={{ color: "var(--danger)", fontWeight: 600 }}>Sem unidade definida</span>}
              </p>
            </div>
            <div>
              <p style={rotulo}>Localidade</p>
              <p style={{ margin: "0.2rem 0 0" }}>{p.localidade || "Corporativo"}</p>
            </div>
            <div>
              <p style={rotulo}>Projeto</p>
              <p style={{ margin: "0.2rem 0 0" }}>{p.projeto || <span className="text-muted">sem projeto</span>}</p>
            </div>
          </div>
        ) : (
          <div>
            <SeletorUnidade id="estUnidade" valor={unidadeId} onChange={setUnidadeId} />
            <SeletorLocalidade id="estLocalidade" valor={localidadeId} onChange={setLocalidadeId} />
            <div className="form-field">
              <label htmlFor="estProjeto">Projeto (opcional)</label>
              <select id="estProjeto" value={projetoId} onChange={(e) => setProjetoId(e.target.value)}>
                <option value="">Nenhum</option>
                {projetos.filter((x) => x.ativo || String(x.id) === projetoId).map((x) => (
                  <option key={x.id} value={x.id}>{x.nome}{x.ativo ? "" : " (inativo)"}</option>
                ))}
              </select>
            </div>
            {erro && <p className="field-helper" style={{ color: "var(--danger)" }}>{erro}</p>}
            <div style={{ display: "flex", gap: "0.75rem", marginTop: "0.75rem" }}>
              <button type="button" className="btn-primary" onClick={salvar} disabled={salvando}>{salvando ? "Salvando..." : "Salvar"}</button>
              <button type="button" className="btn-secondary" onClick={() => setEditando(false)} disabled={salvando}>Cancelar</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
