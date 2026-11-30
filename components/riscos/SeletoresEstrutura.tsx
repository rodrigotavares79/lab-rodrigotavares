"use client";

import { useEffect, useState } from "react";
import SolicitarCadastro from "@/components/riscos/SolicitarCadastro";
import { arvoreOrdenada, caminhoUnidade, type Unidade } from "@/lib/estruturaRegras";

// B30 · Campos de unidade organizacional e localidade para os cadastros de
// risco, ativo crítico e assessment. Mostram só os itens ativos (mais o que
// já estiver escolhido) e trazem o pedido de inclusão embaixo.

type Localidade = { id: number; nome: string; tipo: string; cidade: string | null; uf: string | null; ativo: boolean };

export function SeletorUnidade({ id, valor, onChange, obrigatorio = true, pedirInclusao = true }: { id: string; valor: string; onChange: (v: string) => void; obrigatorio?: boolean; pedirInclusao?: boolean }) {
  const [unidades, setUnidades] = useState<Unidade[]>([]);
  useEffect(() => {
    fetch("/api/unidades").then((r) => r.json()).then((d) => setUnidades(d.unidades || [])).catch(() => setUnidades([]));
  }, []);
  const visiveis = arvoreOrdenada(unidades).filter((u) => u.ativo || String(u.id) === valor);
  const escolhida = unidades.find((u) => String(u.id) === valor);
  return (
    <div className="form-field">
      <label htmlFor={id}>Unidade organizacional{obrigatorio ? " *" : ""}</label>
      <select id={id} value={valor} onChange={(e) => onChange(e.target.value)}>
        <option value="">{obrigatorio ? "Selecione" : "Nenhuma"}</option>
        {visiveis.map((u) => (
          <option key={u.id} value={u.id}>
            {"   ".repeat(u.profundidade)}{u.nome}{u.sigla ? ` (${u.sigla})` : ""} · {u.nivel}
          </option>
        ))}
      </select>
      {escolhida && <span className="field-helper">{caminhoUnidade(escolhida.id, unidades)}</span>}
      {pedirInclusao && <SolicitarCadastro cadastro="unidade" />}
    </div>
  );
}

export function SeletorLocalidade({ id, valor, onChange, pedirInclusao = true }: { id: string; valor: string; onChange: (v: string) => void; pedirInclusao?: boolean }) {
  const [localidades, setLocalidades] = useState<Localidade[]>([]);
  useEffect(() => {
    fetch("/api/localidades").then((r) => r.json()).then((d) => setLocalidades(d.localidades || [])).catch(() => setLocalidades([]));
  }, []);
  const visiveis = localidades.filter((l) => l.ativo || String(l.id) === valor);
  return (
    <div className="form-field">
      <label htmlFor={id}>Localidade</label>
      <select id={id} value={valor} onChange={(e) => onChange(e.target.value)}>
        <option value="">Corporativo (sem localidade específica)</option>
        {visiveis.map((l) => (
          <option key={l.id} value={l.id}>
            {l.nome} · {l.tipo}{l.cidade ? ` · ${l.cidade}${l.uf ? `/${l.uf}` : ""}` : ""}
          </option>
        ))}
      </select>
      {pedirInclusao && <SolicitarCadastro cadastro="localidade" />}
    </div>
  );
}
