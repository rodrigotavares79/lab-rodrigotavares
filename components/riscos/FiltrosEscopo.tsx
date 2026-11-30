"use client";

import { useEffect, useState } from "react";
import { FiltroUnidade, useUnidades } from "@/components/riscos/SeletoresEstrutura";

// B36 · Filtros de escopo dos relatórios e do dashboard: unidade
// organizacional (soma as de baixo; "sem" = sem unidade), localidade
// ("corp" = corporativo) e projeto. O valor vira a query string das APIs
// (/api/dashboard, /api/relatorio, /api/evolucao-riscos) e dos links para a
// lista de riscos.

export type ValorEscopo = { unidade: string; localidade: string; projetoId: string };
export const ESCOPO_VAZIO: ValorEscopo = { unidade: "", localidade: "", projetoId: "" };

/** "unidade=5&localidade=corp" (sem "?"); vazio quando não há filtro. */
export function qsEscopo(v: ValorEscopo): string {
  const q = new URLSearchParams();
  if (v.projetoId) q.set("projetoId", v.projetoId);
  if (v.unidade) q.set("unidade", v.unidade);
  if (v.localidade) q.set("localidade", v.localidade);
  return q.toString();
}

/** Lê o escopo da URL da página (links que já chegam filtrados). */
export function escopoDaUrl(): ValorEscopo {
  if (typeof window === "undefined") return ESCOPO_VAZIO;
  const p = new URLSearchParams(window.location.search);
  const ok = (v: string | null, extra: string) => (v && (/^\d+$/.test(v) || v === extra) ? v : "");
  return { unidade: ok(p.get("unidade"), "sem"), localidade: ok(p.get("localidade"), "corp"), projetoId: ok(p.get("projetoId"), "") };
}

export default function FiltrosEscopo({ valor, onChange }: { valor: ValorEscopo; onChange: (v: ValorEscopo) => void }) {
  const unidades = useUnidades();
  const [localidades, setLocalidades] = useState<{ id: number; nome: string; ativo: boolean }[]>([]);
  const [projetos, setProjetos] = useState<{ id: number; nome: string }[]>([]);
  useEffect(() => {
    fetch("/api/localidades").then((r) => r.json()).then((d) => setLocalidades(d.localidades || [])).catch(() => setLocalidades([]));
    fetch("/api/projetos").then((r) => r.json()).then((d) => setProjetos(d.projetos || [])).catch(() => setProjetos([]));
  }, []);
  const estilo: React.CSSProperties = { maxWidth: "20rem", flex: "1 1 14rem", margin: 0 };
  return (
    <>
      <FiltroUnidade id="escopoUnidade" valor={valor.unidade} onChange={(v) => onChange({ ...valor, unidade: v })} unidades={unidades} style={estilo} />
      <div className="form-field" style={estilo}>
        <label htmlFor="escopoLocalidade">Localidade</label>
        <select id="escopoLocalidade" value={valor.localidade} onChange={(e) => onChange({ ...valor, localidade: e.target.value })}>
          <option value="">Todas</option>
          <option value="corp">Corporativo (sem localidade)</option>
          {localidades.map((l) => (
            <option key={l.id} value={l.id}>{l.nome}{l.ativo ? "" : " (inativa)"}</option>
          ))}
        </select>
      </div>
      <div className="form-field" style={estilo}>
        <label htmlFor="escopoProjeto">Projeto</label>
        <select id="escopoProjeto" value={valor.projetoId} onChange={(e) => onChange({ ...valor, projetoId: e.target.value })}>
          <option value="">Todos os projetos</option>
          {projetos.map((p) => (
            <option key={p.id} value={p.id}>{p.nome}</option>
          ))}
        </select>
      </div>
    </>
  );
}
