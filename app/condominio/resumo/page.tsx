"use client";

import { useCallback, useEffect, useState } from "react";
import Footer from "@/components/Footer";
import cs from "../condominio.module.css";
import { gerarXlsx, baixarArquivo } from "@/lib/planilhaXlsx";
import { formatarDias, percentual, rotuloMes, somarMeses } from "@/lib/condominioResumo";
import { formatarReais } from "@/lib/condominioReservas";

type Kpis = {
  abertos: number; urgentes: number; concluidos: number; cancelados: number; concluidos_no_prazo: number;
  tempo_medio_dias: number | null; em_aberto_agora: number; atrasados_agora: number;
};
type Dados = {
  mes: string; mesAtual: string; condominio: string; kpis: Kpis;
  porCategoria: { categoria: string; abertos: number; concluidos: number; em_aberto: number }[];
  porLocal: { local: string; abertos: number }[];
  chamadosDoMes: { id: number; titulo: string; categoria: string | null; urgencia: string; status: string; local: string; aberto_por_nome: string; criado_em: string; prazo_sla: string | null; encerrado_em: string | null }[];
  reservasPorArea: { area: string; confirmadas: number; canceladas: number; a_cobrar: number }[];
  cobranca: { unidade: string; reservas: number; detalhe: string; valor: number }[];
};

function data(iso: string | null) {
  return iso ? new Date(iso).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }) : "—";
}

function Numero({ rotulo, valor, dica, alerta }: { rotulo: string; valor: string | number; dica?: string; alerta?: boolean }) {
  return (
    <div className={`${cs.indicador} ${alerta ? cs.indicadorAlerta : ""}`} style={{ cursor: "default" }}>
      <span className={cs.indicadorRotulo}>{rotulo}</span>
      <span className={cs.indicadorValor}>{valor}</span>
      {dica && <span className={cs.indicadorDica}>{dica}</span>}
    </div>
  );
}

function Barra({ valor, maximo }: { valor: number; maximo: number }) {
  const largura = maximo > 0 ? Math.max(2, Math.round((valor / maximo) * 100)) : 0;
  return (
    <span style={{ display: "inline-block", width: "100%", minWidth: 80, height: 8, background: "var(--mc-linha)", borderRadius: 4 }}>
      <span style={{ display: "block", width: `${largura}%`, height: 8, background: "var(--mc-azul)", borderRadius: 4 }} />
    </span>
  );
}

export default function ResumoDoMes() {
  const [dados, setDados] = useState<Dados | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback((mes?: string) => {
    setCarregando(true);
    fetch(`/api/condominio-resumo${mes ? `?mes=${mes}` : ""}`)
      .then((r) => r.json())
      .then((d) => {
        if (d.error) throw new Error(d.error);
        setDados(d);
        setErro(null);
      })
      .catch((e) => setErro(e.message || "Erro ao carregar o resumo."))
      .finally(() => setCarregando(false));
  }, []);

  useEffect(() => carregar(), [carregar]);

  function baixarExcel() {
    if (!dados) return;
    const k = dados.kpis;
    const noPrazo = percentual(k.concluidos_no_prazo, k.concluidos);
    const abas = [
      {
        nome: "Resumo",
        cabecalho: ["Indicador", rotuloMes(dados.mes)],
        larguras: [44, 24],
        linhas: [
          ["Condomínio", dados.condominio],
          ["Chamados abertos no mês", k.abertos],
          ["   dos quais urgentes", k.urgentes],
          ["Chamados concluídos no mês", k.concluidos],
          ["Concluídos dentro do prazo", noPrazo === null ? "—" : `${noPrazo}%`],
          ["Tempo médio até concluir", formatarDias(k.tempo_medio_dias)],
          ["Chamados cancelados no mês", k.cancelados],
          ["Em aberto agora", k.em_aberto_agora],
          ["Atrasados agora", k.atrasados_agora],
          ["Reservas confirmadas no mês", dados.reservasPorArea.reduce((s, r) => s + r.confirmadas, 0)],
          ["Taxas de reserva a cobrar (R$)", dados.cobranca.reduce((s, c) => s + c.valor, 0)],
        ],
      },
      {
        nome: "Por categoria",
        cabecalho: ["Categoria", "Abertos no mês", "Concluídos no mês", "Em aberto agora"],
        larguras: [30, 16, 18, 16],
        linhas: dados.porCategoria.map((c) => [c.categoria, c.abertos, c.concluidos, c.em_aberto]),
      },
      {
        nome: "Por local",
        cabecalho: ["Local", "Abertos no mês"],
        larguras: [30, 16],
        linhas: dados.porLocal.map((l) => [l.local, l.abertos]),
      },
      {
        nome: "Chamados do mês",
        cabecalho: ["Nº", "Título", "Categoria", "Urgência", "Status", "Local", "Aberto por", "Aberto em", "Encerrado em"],
        larguras: [8, 44, 22, 10, 14, 22, 24, 12, 13],
        linhas: dados.chamadosDoMes.map((c) => [c.id, c.titulo, c.categoria ?? "", c.urgencia, c.status, c.local, c.aberto_por_nome, data(c.criado_em), data(c.encerrado_em)]),
      },
      {
        nome: "Reservas",
        cabecalho: ["Área", "Confirmadas", "Canceladas", "A cobrar (R$)"],
        larguras: [28, 14, 14, 16],
        linhas: dados.reservasPorArea.map((r) => [r.area, r.confirmadas, r.canceladas, r.a_cobrar]),
      },
      {
        nome: "Cobrança no boleto",
        cabecalho: ["Unidade", "Reservas", "Detalhe", "Valor (R$)"],
        larguras: [22, 10, 60, 14],
        linhas: dados.cobranca.map((c) => [c.unidade, c.reservas, c.detalhe, c.valor]),
      },
    ];
    baixarArquivo(gerarXlsx(abas), `resumo-condominio-${dados.mes}.xlsx`);
  }

  const k = dados?.kpis;
  const noPrazo = k ? percentual(k.concluidos_no_prazo, k.concluidos) : null;
  const maxCategoria = Math.max(0, ...(dados?.porCategoria ?? []).map((c) => c.abertos));
  const maxLocal = Math.max(0, ...(dados?.porLocal ?? []).map((l) => l.abertos));
  const totalCobrar = (dados?.cobranca ?? []).reduce((s, c) => s + c.valor, 0);

  return (
    <>
      <section className="content-block">
        <div className="container">
          <span className="eyebrow">Gestão de Condomínio</span>
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "1rem" }}>
            <h1>Resumo do mês</h1>
            {dados && (
              <button type="button" className="btn-secondary" onClick={baixarExcel}>Baixar Excel</button>
            )}
          </div>
          <p className="lede">O que aconteceu no condomínio no mês, para a prestação de contas e a cobrança das reservas.</p>

          {dados && (
            <div className={cs.calendarioTopo} style={{ maxWidth: "26rem", marginTop: "1.5rem" }}>
              <button type="button" className={cs.acaoTabela} onClick={() => carregar(somarMeses(dados.mes, -1))} aria-label="Mês anterior">←</button>
              <span className={cs.calendarioMes}>{rotuloMes(dados.mes)}</span>
              <button type="button" className={cs.acaoTabela} disabled={dados.mes >= dados.mesAtual}
                onClick={() => carregar(somarMeses(dados.mes, 1))} aria-label="Próximo mês">→</button>
            </div>
          )}

          {carregando && !dados && <p className="text-muted" style={{ marginTop: "2rem" }}>Carregando...</p>}
          {erro && (
            <div className="error-banner" style={{ marginTop: "1rem" }}>
              <span className="success-icon error-icon">!</span><span className="success-text">{erro}</span>
            </div>
          )}

          {dados && k && (
            <div className="dashboard" style={{ marginTop: "1.5rem", opacity: carregando ? 0.5 : 1 }}>
              <section aria-label="Chamados do mês" className={cs.painelDia}>
                <Numero rotulo="Abertos no mês" valor={k.abertos} dica={`${k.urgentes} urgente(s)`} />
                <Numero rotulo="Concluídos no mês" valor={k.concluidos}
                  dica={noPrazo === null ? "nenhum concluído" : `${noPrazo}% dentro do prazo`} />
                <Numero rotulo="Tempo médio até concluir" valor={formatarDias(k.tempo_medio_dias)} />
                <Numero rotulo="Cancelados no mês" valor={k.cancelados} />
              </section>
              {dados.mes === dados.mesAtual && (
                <section aria-label="Situação agora" className={cs.painelDia}>
                  <Numero rotulo="Em aberto agora" valor={k.em_aberto_agora} dica="Aberto ou em andamento" />
                  <Numero rotulo="Atrasados agora" valor={k.atrasados_agora} dica="Passaram do prazo" alerta={k.atrasados_agora > 0} />
                </section>
              )}

              <div className="dash-panel">
                <div className="dash-panel-header">Chamados por categoria</div>
                <div className="dash-panel-body">
                  {dados.porCategoria.length === 0 ? <p className="text-muted" style={{ margin: 0 }}>Nenhum chamado no mês.</p> : (
                    <div className="dash-table-scroll">
                      <table className="dash-table">
                        <thead><tr><th>Categoria</th><th>Abertos no mês</th><th style={{ width: "30%" }} /><th>Concluídos no mês</th><th>Em aberto agora</th></tr></thead>
                        <tbody>
                          {dados.porCategoria.map((c) => (
                            <tr key={c.categoria}>
                              <td>{c.categoria}</td><td>{c.abertos}</td><td><Barra valor={c.abertos} maximo={maxCategoria} /></td>
                              <td>{c.concluidos}</td><td>{c.em_aberto}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>

              {dados.porLocal.length > 0 && (
                <div className="dash-panel">
                  <div className="dash-panel-header">Onde foram os chamados do mês</div>
                  <div className="dash-panel-body">
                    <table className="dash-table">
                      <tbody>
                        {dados.porLocal.map((l) => (
                          <tr key={l.local}><td style={{ width: "30%" }}>{l.local}</td><td style={{ width: "10%" }}>{l.abertos}</td><td><Barra valor={l.abertos} maximo={maxLocal} /></td></tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              <div className="dash-panel">
                <div className="dash-panel-header">Reservas do mês · a cobrar no boleto: {formatarReais(totalCobrar)}</div>
                <div className="dash-panel-body">
                  {dados.reservasPorArea.length === 0 ? <p className="text-muted" style={{ margin: 0 }}>Nenhuma reserva com data neste mês.</p> : (
                    <>
                      <div className="dash-table-scroll">
                        <table className="dash-table">
                          <thead><tr><th>Área</th><th>Confirmadas</th><th>Canceladas</th><th>A cobrar</th></tr></thead>
                          <tbody>
                            {dados.reservasPorArea.map((r) => (
                              <tr key={r.area}><td>{r.area}</td><td>{r.confirmadas}</td><td>{r.canceladas}</td><td>{formatarReais(r.a_cobrar)}</td></tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      {dados.cobranca.length > 0 && (
                        <>
                          <h3 style={{ fontSize: "1rem", margin: "1.5rem 0 0.5rem" }}>Cobrança por unidade</h3>
                          <div className="dash-table-scroll">
                            <table className="dash-table">
                              <thead><tr><th>Unidade</th><th>Reservas</th><th>Valor</th></tr></thead>
                              <tbody>
                                {dados.cobranca.map((c) => (
                                  <tr key={c.unidade}>
                                    <td>{c.unidade}<span className="text-muted" style={{ display: "block", fontSize: "0.78rem", whiteSpace: "normal" }}>{c.detalhe}</span></td>
                                    <td>{c.reservas}</td><td>{formatarReais(c.valor)}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </>
                      )}
                    </>
                  )}
                </div>
              </div>

              <p className="field-helper">
                A lista completa dos chamados abertos no mês ({dados.chamadosDoMes.length}) vai na planilha do Excel.
              </p>
            </div>
          )}
        </div>
      </section>
      <Footer />
    </>
  );
}
