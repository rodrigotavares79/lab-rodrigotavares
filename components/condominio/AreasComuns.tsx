"use client";

import { useEffect, useState, FormEvent } from "react";
import cs from "@/app/condominio/condominio.module.css";
import { CONFIG_AREA_PADRAO, calcularTaxa, formatarReais } from "@/lib/condominioReservas";

type Area = {
  id: number; nome: string; regulamento: string | null; ativo: boolean;
  permitePeriodos: boolean; permitePreparo: boolean;
  antecedenciaMinDias: number; antecedenciaMaxDias: number; limiteMesUnidade: number;
  taxaPercentual: number; cancelamentoDias: number; valorTaxa: number;
};
type Form = Omit<Area, "id" | "valorTaxa">;

const NOVA: Form = { nome: "", regulamento: "", ativo: true, ...CONFIG_AREA_PADRAO };

async function enviar(url: string, method: string, corpo: unknown) {
  const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || "Não foi possível salvar.");
  return body;
}

function Numero({ id, rotulo, valor, onChange, min, max, passo }: {
  id: string; rotulo: string; valor: number; onChange: (v: number) => void; min: number; max: number; passo?: number;
}) {
  return (
    <div className="form-field">
      <label htmlFor={id}>{rotulo}</label>
      <input id={id} type="number" min={min} max={max} step={passo ?? 1} value={Number.isFinite(valor) ? valor : ""}
        onChange={(e) => onChange(e.target.value === "" ? NaN : Number(e.target.value))} required />
    </div>
  );
}

function FormArea({ inicial, salarioMinimo, onSalvar, onCancelar }: {
  inicial: Form; salarioMinimo: number; onSalvar: (f: Form) => Promise<void>; onCancelar: () => void;
}) {
  const [f, setF] = useState<Form>(inicial);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const muda = <K extends keyof Form>(k: K, v: Form[K]) => setF((x) => ({ ...x, [k]: v }));

  async function salvar(e: FormEvent) {
    e.preventDefault();
    setSalvando(true);
    setErro(null);
    try {
      await onSalvar(f);
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Erro ao salvar.");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <form className="risk-form" onSubmit={salvar} style={{ marginTop: "1rem" }}>
      <div className="form-grid">
        <div className="form-field form-field-wide">
          <label htmlFor="areaNome">Nome</label>
          <input id="areaNome" value={f.nome} onChange={(e) => muda("nome", e.target.value)} placeholder="Ex.: Salão de festas" required />
        </div>
        <Numero id="antMin" rotulo="Antecedência mínima (dias)" valor={f.antecedenciaMinDias} onChange={(v) => muda("antecedenciaMinDias", v)} min={0} max={365} />
        <Numero id="antMax" rotulo="Antecedência máxima (dias)" valor={f.antecedenciaMaxDias} onChange={(v) => muda("antecedenciaMaxDias", v)} min={1} max={730} />
        <Numero id="limite" rotulo="Reservas por unidade no mês" valor={f.limiteMesUnidade} onChange={(v) => muda("limiteMesUnidade", v)} min={1} max={31} />
        <Numero id="cancel" rotulo="Cancelar sem cobrança até (dias antes)" valor={f.cancelamentoDias} onChange={(v) => muda("cancelamentoDias", v)} min={0} max={365} />
        <div className="form-field">
          <Numero id="taxa" rotulo="Taxa (% do salário mínimo)" valor={f.taxaPercentual} onChange={(v) => muda("taxaPercentual", v)} min={0} max={1000} passo={0.01} />
          <p className="field-helper">= {formatarReais(calcularTaxa(salarioMinimo, Number.isFinite(f.taxaPercentual) ? f.taxaPercentual : 0))} por reserva</p>
        </div>
        <label className="form-field" style={{ flexDirection: "row", alignItems: "center", gap: "0.5rem", fontWeight: 400 }}>
          <input type="checkbox" checked={f.permitePeriodos} onChange={(e) => muda("permitePeriodos", e.target.checked)} />
          Permite reservar por período (manhã, tarde, noite)
        </label>
        <label className="form-field" style={{ flexDirection: "row", alignItems: "center", gap: "0.5rem", fontWeight: 400 }}>
          <input type="checkbox" checked={f.permitePreparo} onChange={(e) => muda("permitePreparo", e.target.checked)} />
          Permite reservar o dia anterior para preparar o ambiente
        </label>
        <label className="form-field" style={{ flexDirection: "row", alignItems: "center", gap: "0.5rem", fontWeight: 400 }}>
          <input type="checkbox" checked={f.ativo} onChange={(e) => muda("ativo", e.target.checked)} />
          Disponível para reserva
        </label>
        <div className="form-field form-field-wide">
          <label htmlFor="regulamento">Regulamento</label>
          <textarea id="regulamento" rows={8} value={f.regulamento ?? ""} onChange={(e) => muda("regulamento", e.target.value)}
            placeholder="Cole aqui o regulamento de uso aprovado. O morador precisa aceitá-lo para reservar." />
        </div>
      </div>
      <div className="form-actions">
        <button type="submit" className="btn-primary" disabled={salvando}>{salvando ? "Salvando..." : "Salvar área"}</button>
        <button type="button" className="btn-secondary" onClick={onCancelar}>Cancelar</button>
      </div>
      {erro && (
        <div className="error-banner" style={{ marginTop: "0.75rem" }}>
          <span className="success-icon error-icon">!</span><span className="success-text">{erro}</span>
        </div>
      )}
    </form>
  );
}

// Painel "Áreas comuns" das Configurações.
export default function AreasComuns() {
  const [areas, setAreas] = useState<Area[]>([]);
  const [salario, setSalario] = useState(0);
  const [salarioForm, setSalarioForm] = useState("");
  const [podeEditar, setPodeEditar] = useState(false);
  const [editando, setEditando] = useState<number | "nova" | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [okSalario, setOkSalario] = useState(false);

  function carregar() {
    fetch("/api/condominio-areas")
      .then((r) => r.json())
      .then((d) => {
        if (d.error) throw new Error(d.error);
        setAreas(d.areas || []);
        setSalario(Number(d.salarioMinimo));
        setSalarioForm(String(d.salarioMinimo));
        setPodeEditar(!!d.podeEditar);
      })
      .catch((e) => setErro(e.message));
  }
  useEffect(carregar, []);

  async function salvarArea(f: Form) {
    if (editando === "nova") await enviar("/api/condominio-areas", "POST", f);
    else await enviar(`/api/condominio-areas/${editando}`, "PATCH", f);
    setEditando(null);
    carregar();
  }

  async function salvarSalario(e: FormEvent) {
    e.preventDefault();
    setErro(null);
    setOkSalario(false);
    try {
      await enviar("/api/condominio-config", "PUT", { salarioMinimo: Number(salarioForm.replace(",", ".")) });
      setOkSalario(true);
      carregar();
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Erro ao salvar.");
    }
  }

  return (
    <div className="dash-panel" style={{ marginTop: "2rem" }}>
      <div className="dash-panel-header">Áreas comuns (reservas)</div>
      <div className="dash-panel-body">
        <form onSubmit={salvarSalario} style={{ display: "flex", gap: "0.5rem", alignItems: "flex-end", flexWrap: "wrap" }}>
          <div className="form-field" style={{ maxWidth: "14rem" }}>
            <label htmlFor="salario">Salário mínimo vigente (R$)</label>
            <input id="salario" inputMode="decimal" value={salarioForm} onChange={(e) => setSalarioForm(e.target.value)} disabled={!podeEditar} />
          </div>
          {podeEditar && <button type="submit" className="btn-secondary">Salvar</button>}
          {okSalario && <span className="text-muted" style={{ fontSize: "0.85rem" }}>Salvo.</span>}
        </form>
        <p className="field-helper">Base da taxa de uso. Atualize em janeiro, quando sai o novo valor. Reservas já feitas mantêm a taxa calculada na hora.</p>

        <div className="dash-table-scroll" style={{ marginTop: "1rem" }}>
          <table className="dash-table">
            <thead><tr><th>Área</th><th>Antecedência</th><th>Limite/mês</th><th>Taxa</th><th>Situação</th>{podeEditar && <th />}</tr></thead>
            <tbody>
              {areas.map((a) => (
                <tr key={a.id} className={a.ativo ? undefined : cs.linhaInativa}>
                  <td>{a.nome}</td>
                  <td>{a.antecedenciaMinDias} a {a.antecedenciaMaxDias} dias</td>
                  <td>{a.limiteMesUnidade}</td>
                  <td>{a.valorTaxa > 0 ? `${formatarReais(a.valorTaxa)} (${a.taxaPercentual}%)` : "Sem taxa"}</td>
                  <td><span className={`${cs.situacao} ${a.ativo ? cs.situacaoAtivo : cs.situacaoInativo}`}>{a.ativo ? "Ativa" : "Inativa"}</span></td>
                  {podeEditar && (
                    <td><button type="button" className={cs.acaoTabela} onClick={() => setEditando(a.id)}>Editar</button></td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {podeEditar && editando === null && (
          <button type="button" className="btn-secondary" style={{ marginTop: "1rem" }} onClick={() => setEditando("nova")}>
            + Nova área
          </button>
        )}
        {editando !== null && (
          <FormArea
            key={String(editando)}
            inicial={editando === "nova" ? NOVA : (({ id: _id, valorTaxa: _v, ...resto }) => resto)(areas.find((a) => a.id === editando)!)}
            salarioMinimo={salario}
            onSalvar={salvarArea}
            onCancelar={() => setEditando(null)}
          />
        )}
        {erro && (
          <div className="error-banner" style={{ marginTop: "0.75rem" }}>
            <span className="success-icon error-icon">!</span><span className="success-text">{erro}</span>
          </div>
        )}
      </div>
    </div>
  );
}
