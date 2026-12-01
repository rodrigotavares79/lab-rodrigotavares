"use client";

import { useCallback, useEffect, useMemo, useState, FormEvent } from "react";
import Footer from "@/components/Footer";
import cs from "../condominio.module.css";
import {
  PERIODOS,
  cancelamentoSemPenalidade,
  diaLivre,
  formatarData,
  formatarReais,
  janelaDeReserva,
  ocupacoesDaReserva,
  periodosLivres,
  prazoCancelamentoGratis,
  somarDias,
  type Ocupacao,
  type Periodo,
} from "@/lib/condominioReservas";

type Area = {
  id: number; nome: string; regulamento: string | null;
  permitePeriodos: boolean; permitePreparo: boolean;
  antecedenciaMinDias: number; antecedenciaMaxDias: number;
  limiteMesUnidade: number; taxaPercentual: number; cancelamentoDias: number; valorTaxa: number;
};
type ReservaOcupacao = { data: string; periodo: Periodo; preparo: boolean; minha: boolean; unidade: string | null };
type MinhaReserva = {
  id: number; data: string; periodo: Periodo; preparo: boolean; status: string; valor_taxa: number;
  taxa_situacao: string; observacao: string | null; area: string; cancelamento_dias: number; reservado_por_nome: string | null;
};
type ReservaAdmin = MinhaReserva & { unidade_rotulo: string; reservado_por_email: string; motivo_cancelamento: string | null };
type Dados = {
  hoje: string; mes: string; areas: Area[]; areaId: number | null; ocupacao: ReservaOcupacao[];
  minhaUnidade: { id: number; rotulo: string } | null; minhasReservas: MinhaReserva[];
  administracao: null | { reservasDoMes: ReservaAdmin[]; totalACobrar: number; unidades: { id: number; rotulo: string }[]; podeReservarParaOutros: boolean };
};

const SEMANA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

// "Dezembro de 2026" (só a primeira letra em maiúscula).
function nomeDoMes(mes: string) {
  const t = new Date(`${mes}-01T12:00:00Z`).toLocaleDateString("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" });
  return t.charAt(0).toUpperCase() + t.slice(1);
}

function mesSeguinte(mes: string, n: number) {
  const [a, m] = mes.split("-").map(Number);
  const d = new Date(Date.UTC(a, m - 1 + n, 1));
  return d.toISOString().slice(0, 7);
}

function descricaoReserva(r: { periodo: string; preparo: boolean; data: string }) {
  return `${formatarData(r.data)} · ${r.periodo}${r.preparo ? ` · preparo em ${formatarData(somarDias(r.data, -1))}` : ""}`;
}

function Erro({ texto }: { texto: string | null }) {
  if (!texto) return null;
  return (
    <div className="error-banner" style={{ marginTop: "0.75rem" }}>
      <span className="success-icon error-icon">!</span>
      <span className="success-text">{texto}</span>
    </div>
  );
}

// Cancelamento com aviso de cobrança antes de confirmar.
function Cancelar({ reserva, hoje, cancelamentoDias, gestor, onFeito }: {
  reserva: { id: number; data: string; valor_taxa: number }; hoje: string; cancelamentoDias: number; gestor: boolean; onFeito: () => void;
}) {
  const [aberto, setAberto] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [dispensar, setDispensar] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const gratis = cancelamentoSemPenalidade(reserva.data, hoje, cancelamentoDias) || reserva.valor_taxa === 0;

  async function confirmar() {
    setEnviando(true);
    setErro(null);
    try {
      const res = await fetch(`/api/condominio-reservas/${reserva.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ acao: "cancelar", motivo, dispensarTaxa: dispensar }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "Não foi possível cancelar.");
      onFeito();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro ao cancelar.");
    } finally {
      setEnviando(false);
    }
  }

  if (!aberto) {
    return <button type="button" className={cs.acaoTabela} onClick={() => setAberto(true)}>Cancelar</button>;
  }
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem", maxWidth: "22rem", whiteSpace: "normal" }}>
      <span style={{ fontSize: "0.82rem" }}>
        {gratis
          ? "Cancelamento sem cobrança."
          : `O prazo para cancelar sem cobrança terminou em ${formatarData(prazoCancelamentoGratis(reserva.data, cancelamentoDias))}. A taxa de ${formatarReais(reserva.valor_taxa)} será mantida no boleto.`}
      </span>
      <input value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Motivo (opcional)" aria-label="Motivo do cancelamento" />
      {gestor && !gratis && (
        <label style={{ fontSize: "0.82rem", display: "flex", gap: "0.4rem", alignItems: "center" }}>
          <input type="checkbox" checked={dispensar} onChange={(e) => setDispensar(e.target.checked)} />
          Dispensar a taxa
        </label>
      )}
      <span className={cs.acoesLinha} style={{ justifyContent: "flex-start" }}>
        <button type="button" className={cs.acaoTabela} disabled={enviando} onClick={confirmar}>
          {enviando ? "Cancelando..." : "Confirmar cancelamento"}
        </button>
        <button type="button" className={cs.acaoTabela} onClick={() => setAberto(false)}>Voltar</button>
      </span>
      <Erro texto={erro} />
    </div>
  );
}

export default function Reservas() {
  const [dados, setDados] = useState<Dados | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erroCarga, setErroCarga] = useState<string | null>(null);
  const [areaId, setAreaId] = useState<number | null>(null);
  const [mes, setMes] = useState<string | null>(null);

  const [diaSel, setDiaSel] = useState<string | null>(null);
  const [periodo, setPeriodo] = useState<Periodo | "">("");
  const [preparo, setPreparo] = useState(false);
  const [observacao, setObservacao] = useState("");
  const [aceite, setAceite] = useState(false);
  const [verRegulamento, setVerRegulamento] = useState(false);
  const [unidadeOutra, setUnidadeOutra] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [sucesso, setSucesso] = useState<string | null>(null);

  const carregar = useCallback((area: number | null, m: string | null) => {
    const p = new URLSearchParams();
    if (area) p.set("area", String(area));
    if (m) p.set("mes", m);
    fetch(`/api/condominio-reservas?${p}`)
      .then((r) => r.json())
      .then((d) => {
        if (d.error) throw new Error(d.error);
        setDados(d);
        setAreaId(d.areaId);
        setMes(d.mes);
      })
      .catch((e) => setErroCarga(e.message || "Erro ao carregar as reservas."))
      .finally(() => setCarregando(false));
  }, []);

  useEffect(() => carregar(null, null), [carregar]);

  const area = dados?.areas.find((a) => a.id === areaId) ?? null;
  const gestor = !!dados?.administracao?.podeReservarParaOutros;

  const ocupacoes: Ocupacao[] = useMemo(
    () => (dados?.ocupacao ?? []).flatMap((r) => ocupacoesDaReserva(r)),
    [dados]
  );
  const minhasDatas = useMemo(
    () => new Set((dados?.ocupacao ?? []).filter((r) => r.minha).flatMap((r) => ocupacoesDaReserva(r).map((o) => o.data))),
    [dados]
  );

  const janela = dados && area ? janelaDeReserva(dados.hoje, area) : null;

  function trocarMes(n: number) {
    if (!mes) return;
    const novo = mesSeguinte(mes, n);
    setDiaSel(null);
    carregar(areaId, novo);
  }

  function trocarArea(id: number) {
    setDiaSel(null);
    setAceite(false);
    carregar(id, mes);
  }

  function escolherDia(d: string) {
    setDiaSel(d);
    setErro(null);
    setSucesso(null);
    setPreparo(false);
    const livres = area ? periodosLivres(d, ocupacoes, area.permitePeriodos) : [];
    setPeriodo(livres.includes("Dia inteiro") ? "Dia inteiro" : livres[0] ?? "");
  }

  const livresDoDia = diaSel && area ? periodosLivres(diaSel, ocupacoes, area.permitePeriodos) : [];
  const preparoPossivel = !!diaSel && !!area?.permitePreparo && diaLivre(somarDias(diaSel, -1), ocupacoes);

  async function reservar(e: FormEvent) {
    e.preventDefault();
    if (!area || !diaSel || !periodo) return;
    setEnviando(true);
    setErro(null);
    setSucesso(null);
    try {
      const res = await fetch("/api/condominio-reservas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          areaId: area.id, data: diaSel, periodo, preparo, observacao,
          aceiteRegulamento: aceite,
          ...(unidadeOutra ? { unidadeId: Number(unidadeOutra) } : {}),
        }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "Não foi possível reservar.");
      setSucesso(`Reserva confirmada: ${area.nome}, ${formatarData(diaSel)} (${periodo.toLowerCase()}).`);
      setDiaSel(null);
      setObservacao("");
      setAceite(false);
      setUnidadeOutra("");
      carregar(area.id, mes);
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Erro ao reservar.");
    } finally {
      setEnviando(false);
    }
  }

  async function alterarTaxa(id: number, situacao: string) {
    await fetch(`/api/condominio-reservas/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ acao: "taxa", situacao }),
    });
    carregar(areaId, mes);
  }

  function baixarPlanilha() {
    if (!dados?.administracao || !mes) return;
    const linhas = [["Data", "Área", "Período", "Preparo", "Unidade", "Reservado por", "Status", "Taxa (R$)", "Situação da taxa"]];
    for (const r of dados.administracao.reservasDoMes) {
      linhas.push([
        formatarData(r.data), r.area, r.periodo, r.preparo ? "Sim" : "Não", r.unidade_rotulo, r.reservado_por_nome ?? "",
        r.status, r.valor_taxa.toFixed(2).replace(".", ","), r.taxa_situacao,
      ]);
    }
    const csv = linhas.map((l) => l.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(";")).join("\r\n");
    const url = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `reservas-${mes}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  // Grade do mês.
  const celulas = useMemo(() => {
    if (!mes) return [];
    const primeiro = `${mes}-01`;
    const deslocamento = new Date(`${primeiro}T12:00:00Z`).getUTCDay();
    const lista: (string | null)[] = Array(deslocamento).fill(null);
    for (let d = primeiro; d.startsWith(mes); d = somarDias(d, 1)) lista.push(d);
    return lista;
  }, [mes]);

  const podeVoltar = !!(mes && dados && mes > dados.hoje.slice(0, 7));
  const podeAvancar = !!(mes && janela && mes < janela.ate.slice(0, 7));

  return (
    <>
      <section className="content-block">
        <div className="container">
          <span className="eyebrow">Gestão de Condomínio</span>
          <h1>Reservas</h1>
          <p className="lede">Escolha a área e o dia. A reserva vale na hora.</p>

          {carregando && <p className="text-muted" style={{ marginTop: "2rem" }}>Carregando...</p>}
          <Erro texto={erroCarga} />

          {dados && dados.areas.length === 0 && (
            <p className="text-muted" style={{ marginTop: "2rem" }}>Nenhuma área disponível para reserva no momento.</p>
          )}

          {dados && area && janela && mes && (
            <div className="dashboard" style={{ marginTop: "1.5rem" }}>
              {dados.areas.length > 1 && (
                <div className={cs.chips} role="group" aria-label="Área">
                  {dados.areas.map((a) => (
                    <button key={a.id} type="button" className={`${cs.chip} ${a.id === area.id ? cs.chipAtivo : ""}`}
                      aria-pressed={a.id === area.id} onClick={() => trocarArea(a.id)}>{a.nome}</button>
                  ))}
                </div>
              )}

              <div className="dash-panel">
                <div className="dash-panel-header">{area.nome} — regras</div>
                <div className="dash-panel-body">
                  <div className={cs.regras}>
                    <span><span className={cs.regraRotulo}>Quando</span>de {formatarData(janela.de)} a {formatarData(janela.ate)}</span>
                    <span><span className={cs.regraRotulo}>Limite</span>{area.limiteMesUnidade} reserva(s) por unidade no mês</span>
                    <span><span className={cs.regraRotulo}>Taxa de uso</span>{area.valorTaxa > 0 ? `${formatarReais(area.valorTaxa)} no boleto` : "Sem taxa"}</span>
                    <span><span className={cs.regraRotulo}>Cancelamento</span>sem cobrança até {area.cancelamentoDias} dias antes</span>
                    <span><span className={cs.regraRotulo}>Formato</span>{area.permitePeriodos ? "dia inteiro ou período" : "dia inteiro"}{area.permitePreparo ? "; pode incluir o dia anterior para preparar" : ""}</span>
                  </div>
                  {area.regulamento && (
                    <div style={{ marginTop: "1rem" }}>
                      <button type="button" className={cs.acaoTabela} onClick={() => setVerRegulamento(!verRegulamento)} aria-expanded={verRegulamento}>
                        {verRegulamento ? "Esconder regulamento" : "Ler o regulamento"}
                      </button>
                      {verRegulamento && <div className={cs.regulamento} style={{ marginTop: "0.75rem" }}>{area.regulamento}</div>}
                    </div>
                  )}
                </div>
              </div>

              <div className={cs.calendario}>
                <div className={cs.calendarioTopo}>
                  <button type="button" className={cs.acaoTabela} disabled={!podeVoltar} onClick={() => trocarMes(-1)} aria-label="Mês anterior">←</button>
                  <span className={cs.calendarioMes}>{nomeDoMes(mes)}</span>
                  <button type="button" className={cs.acaoTabela} disabled={!podeAvancar} onClick={() => trocarMes(1)} aria-label="Próximo mês">→</button>
                </div>
                <div className={cs.calendarioGrade}>
                  {SEMANA.map((d) => <span key={d} className={cs.calendarioSemana}>{d}</span>)}
                  {celulas.map((d, i) => {
                    if (!d) return <span key={`v${i}`} className={`${cs.dia} ${cs.diaVazio}`} />;
                    const naJanela = d >= janela.de && d <= janela.ate;
                    const doDia = ocupacoes.filter((o) => o.data === d);
                    const livres = periodosLivres(d, ocupacoes, area.permitePeriodos);
                    const estado = doDia.length === 0 ? cs.diaLivre : livres.length > 0 ? cs.diaParcial : cs.diaOcupado;
                    const info = doDia.some((o) => o.preparo)
                      ? "preparo"
                      : doDia.length === 0 ? "livre" : livres.length > 0 ? `livre: ${livres.join(", ").toLowerCase()}` : "reservado";
                    return (
                      <button key={d} type="button" disabled={!naJanela || livres.length === 0}
                        className={`${cs.dia} ${naJanela ? estado : ""} ${minhasDatas.has(d) ? cs.diaMinha : ""} ${diaSel === d ? cs.diaSelecionado : ""}`}
                        onClick={() => escolherDia(d)}
                        aria-label={`${formatarData(d)}: ${naJanela ? info : "fora do prazo de reserva"}`}>
                        <span className={cs.diaNumero}>{Number(d.slice(8))}</span>
                        {naJanela && <span className={cs.diaInfo}>{info}</span>}
                      </button>
                    );
                  })}
                </div>
                <div className={cs.legenda}>
                  <span><span className={cs.legendaCor} style={{ background: "#F4FAF5", borderColor: "#CFE3D4" }} />Livre</span>
                  <span><span className={cs.legendaCor} style={{ background: "#FFF9EC", borderColor: "#EAD9A8" }} />Parcialmente reservado</span>
                  <span><span className={cs.legendaCor} style={{ background: "#FCF1F2", borderColor: "#EBC5CB" }} />Reservado</span>
                  <span><span className={cs.legendaCor} style={{ background: "#fff", borderColor: "var(--mc-azul)", borderWidth: 2 }} />Sua unidade</span>
                </div>
              </div>

              {sucesso && (
                <div className="success-banner">
                  <span className="success-icon">✓</span>
                  <span className="success-text"><strong>{sucesso}</strong><span>Você também recebe a confirmação por e-mail.</span></span>
                </div>
              )}

              {diaSel && (
                <form className="risk-form" onSubmit={reservar} style={{ marginTop: 0 }}>
                  <fieldset className="form-section">
                    <legend>Reservar {area.nome} em {formatarData(diaSel)}</legend>
                    <div className="form-grid">
                      <div className="form-field form-field-wide">
                        <span style={{ fontSize: "0.85rem", fontWeight: 600 }}>Período</span>
                        <div className={cs.chips} role="radiogroup" aria-label="Período">
                          {PERIODOS.filter((p) => area.permitePeriodos || p === "Dia inteiro").map((p) => (
                            <button key={p} type="button" role="radio" aria-checked={periodo === p}
                              disabled={!livresDoDia.includes(p)}
                              className={`${cs.chip} ${periodo === p ? cs.chipAtivo : ""}`}
                              onClick={() => setPeriodo(p)}>{p}</button>
                          ))}
                        </div>
                      </div>
                      {area.permitePreparo && (
                        <label className="form-field form-field-wide" style={{ flexDirection: "row", alignItems: "flex-start", gap: "0.5rem", fontWeight: 400 }}>
                          <input type="checkbox" checked={preparo} disabled={!preparoPossivel} onChange={(e) => setPreparo(e.target.checked)} style={{ marginTop: "0.2rem" }} />
                          <span>
                            Preciso também do dia anterior ({formatarData(somarDias(diaSel, -1))}) para preparar o ambiente
                            <span className="text-muted" style={{ display: "block", fontSize: "0.8rem" }}>
                              {preparoPossivel ? "Sem taxa extra." : "O dia anterior já tem reserva."}
                            </span>
                          </span>
                        </label>
                      )}
                      {gestor && dados.administracao && (
                        <div className="form-field">
                          <label htmlFor="unidadeOutra">Unidade</label>
                          <select id="unidadeOutra" value={unidadeOutra} onChange={(e) => setUnidadeOutra(e.target.value)}>
                            <option value="">{dados.minhaUnidade ? `Minha unidade (${dados.minhaUnidade.rotulo})` : "Escolha a unidade"}</option>
                            {dados.administracao.unidades.map((u) => <option key={u.id} value={u.id}>{u.rotulo}</option>)}
                          </select>
                        </div>
                      )}
                      <div className="form-field form-field-wide">
                        <label htmlFor="observacao">Observação (opcional)</label>
                        <input id="observacao" value={observacao} onChange={(e) => setObservacao(e.target.value)} maxLength={500}
                          placeholder="Ex.: aniversário, cerca de 30 convidados" />
                      </div>
                      <label className="form-field form-field-wide" style={{ flexDirection: "row", alignItems: "flex-start", gap: "0.5rem", fontWeight: 400 }}>
                        <input type="checkbox" checked={aceite} onChange={(e) => setAceite(e.target.checked)} required style={{ marginTop: "0.2rem" }} />
                        <span>
                          Li e aceito o regulamento de uso{area.valorTaxa > 0 ? `, incluindo a taxa de ${formatarReais(area.valorTaxa)} no boleto` : ""}.
                          <span className="text-muted" style={{ display: "block", fontSize: "0.8rem" }}>
                            Cancelamento sem cobrança até {formatarData(prazoCancelamentoGratis(diaSel, area.cancelamentoDias))}.
                          </span>
                        </span>
                      </label>
                    </div>
                  </fieldset>
                  <div className="form-actions">
                    <button type="submit" className="btn-primary"
                      disabled={enviando || !periodo || !aceite || (!dados.minhaUnidade && !unidadeOutra)}>
                      {enviando ? "Reservando..." : "Confirmar reserva"}
                    </button>
                    <button type="button" className="btn-secondary" onClick={() => setDiaSel(null)}>Escolher outro dia</button>
                  </div>
                  {!dados.minhaUnidade && !gestor && (
                    <p className="field-helper">Sua unidade ainda não está vinculada ao seu cadastro. Peça ao síndico para vincular em Condôminos.</p>
                  )}
                  <Erro texto={erro} />
                </form>
              )}

              {/* Minhas reservas */}
              <div className="dash-panel">
                <div className="dash-panel-header">Reservas da minha unidade</div>
                <div className="dash-panel-body">
                  {dados.minhasReservas.length === 0 ? (
                    <p className="text-muted" style={{ margin: 0 }}>Nenhuma reserva recente.</p>
                  ) : (
                    <div className="dash-table-scroll">
                      <table className="dash-table">
                        <thead><tr><th>Área</th><th>Quando</th><th>Taxa</th><th>Status</th><th /></tr></thead>
                        <tbody>
                          {dados.minhasReservas.map((r) => (
                            <tr key={r.id} className={r.status === "Cancelada" ? cs.linhaInativa : undefined}>
                              <td>{r.area}</td>
                              <td style={{ whiteSpace: "normal" }}>{descricaoReserva(r)}</td>
                              <td>{r.valor_taxa > 0 ? `${formatarReais(r.valor_taxa)}${r.taxa_situacao === "Dispensada" ? " (dispensada)" : ""}` : "—"}</td>
                              <td>{r.status}</td>
                              <td>
                                {r.status === "Confirmada" && r.data >= dados.hoje && (
                                  <Cancelar reserva={r} hoje={dados.hoje} cancelamentoDias={r.cancelamento_dias} gestor={gestor}
                                    onFeito={() => carregar(areaId, mes)} />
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

              {/* Administração */}
              {dados.administracao && (
                <div className="dash-panel">
                  <div className="dash-panel-header">
                    Todas as reservas de {nomeDoMes(mes)} · a cobrar no boleto: {formatarReais(dados.administracao.totalACobrar)}
                  </div>
                  <div className="dash-panel-body">
                    {dados.administracao.reservasDoMes.length === 0 ? (
                      <p className="text-muted" style={{ margin: 0 }}>Nenhuma reserva neste mês.</p>
                    ) : (
                      <>
                        <div className="dash-table-scroll">
                          <table className="dash-table">
                            <thead><tr><th>Quando</th><th>Área</th><th>Unidade</th><th>Reservado por</th><th>Status</th><th>Taxa</th>{gestor && <th />}</tr></thead>
                            <tbody>
                              {dados.administracao.reservasDoMes.map((r) => (
                                <tr key={r.id} className={r.status === "Cancelada" ? cs.linhaInativa : undefined}>
                                  <td style={{ whiteSpace: "normal" }}>{descricaoReserva(r)}{r.observacao ? <span className="text-muted" style={{ display: "block", fontSize: "0.78rem" }}>{r.observacao}</span> : null}</td>
                                  <td>{r.area}</td>
                                  <td>{r.unidade_rotulo}</td>
                                  <td>{r.reservado_por_nome ?? "—"}</td>
                                  <td title={r.motivo_cancelamento ?? undefined}>{r.status}</td>
                                  <td>
                                    {r.valor_taxa > 0 ? formatarReais(r.valor_taxa) : "—"}
                                    {r.valor_taxa > 0 && (
                                      <span className="text-muted" style={{ display: "block", fontSize: "0.78rem" }}>
                                        {r.taxa_situacao}
                                        {gestor && (
                                          <> · <button type="button" className={cs.limparFiltros} style={{ fontSize: "0.78rem" }}
                                            onClick={() => alterarTaxa(r.id, r.taxa_situacao === "A cobrar" ? "Dispensada" : "A cobrar")}>
                                            {r.taxa_situacao === "A cobrar" ? "dispensar" : "cobrar"}
                                          </button></>
                                        )}
                                      </span>
                                    )}
                                  </td>
                                  {gestor && (
                                    <td>
                                      {r.status === "Confirmada" && (
                                        <Cancelar reserva={r} hoje={dados.hoje} cancelamentoDias={r.cancelamento_dias ?? area.cancelamentoDias} gestor
                                          onFeito={() => carregar(areaId, mes)} />
                                      )}
                                    </td>
                                  )}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                        <button type="button" className="btn-secondary" style={{ marginTop: "1rem" }} onClick={baixarPlanilha}>
                          Baixar planilha do mês (CSV)
                        </button>
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </section>
      <Footer />
    </>
  );
}
