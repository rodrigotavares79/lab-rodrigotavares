"use client";

import { useState, useEffect, useMemo, FormEvent } from "react";
import Footer from "@/components/Footer";
import cs from "../condominio.module.css";
import AreasComuns from "@/components/condominio/AreasComuns";
import { gerarNomesUnidades, validarLoteUnidades } from "@/lib/condominioRegras";

type Condominio = { id: number; nome: string; prazoUrgenteHoras: number; prazoNormalDias: number };
type Categoria = { id: number; nome: string; ativo: boolean };
type Torre = { id: number; nome: string; ativo: boolean; unidades_ativas: number };
type Unidade = { id: number; nome: string; ativo: boolean; torre_id: number | null; torre: string | null; rotulo: string };

type Dados = {
  condominio: Condominio;
  categorias: Categoria[];
  torres: Torre[];
  unidades: Unidade[];
  variasTorres: boolean;
  podeEditar: boolean;
};

async function enviar(url: string, method: string, corpo: unknown) {
  const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || "Não foi possível salvar.");
  return body;
}

function Situacao({ ativo }: { ativo: boolean }) {
  return (
    <span className={`${cs.situacao} ${ativo ? cs.situacaoAtivo : cs.situacaoInativo}`}>
      {ativo ? "Ativo" : "Inativo"}
    </span>
  );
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

// Linha com nome editável no lugar, mais o botão de ativar/desativar.
function LinhaEditavel({
  nome, ativo, extra, podeEditar, onRenomear, onAlternar,
}: {
  nome: string;
  ativo: boolean;
  extra?: React.ReactNode;
  podeEditar: boolean;
  onRenomear: (novo: string) => Promise<void>;
  onAlternar: () => Promise<void>;
}) {
  const [editando, setEditando] = useState(false);
  const [valor, setValor] = useState(nome);
  const [ocupado, setOcupado] = useState(false);

  async function salvar(e: FormEvent) {
    e.preventDefault();
    setOcupado(true);
    try {
      await onRenomear(valor);
      setEditando(false);
    } catch {
      /* o erro já aparece no painel */
    } finally {
      setOcupado(false);
    }
  }

  async function alternar() {
    setOcupado(true);
    try {
      await onAlternar();
    } catch {
      /* o erro já aparece no painel */
    } finally {
      setOcupado(false);
    }
  }

  return (
    <tr className={ativo ? undefined : cs.linhaInativa}>
      <td style={{ whiteSpace: "normal" }}>
        {editando ? (
          <form onSubmit={salvar} style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
            <input value={valor} onChange={(e) => setValor(e.target.value)} autoFocus aria-label="Novo nome" style={{ maxWidth: "16rem" }} />
            <button type="submit" className={cs.acaoTabela} disabled={ocupado}>Salvar</button>
            <button type="button" className={cs.acaoTabela} onClick={() => { setEditando(false); setValor(nome); }}>Cancelar</button>
          </form>
        ) : nome}
      </td>
      {extra}
      <td><Situacao ativo={ativo} /></td>
      {podeEditar && (
        <td>
          <div className={cs.acoesLinha}>
            {!editando && (
              <button type="button" className={cs.acaoTabela} onClick={() => setEditando(true)}>Renomear</button>
            )}
            <button type="button" className={cs.acaoTabela} disabled={ocupado} onClick={alternar}>
              {ativo ? "Desativar" : "Reativar"}
            </button>
          </div>
        </td>
      )}
    </tr>
  );
}

export default function Configuracoes() {
  const [dados, setDados] = useState<Dados | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erroCarga, setErroCarga] = useState<string | null>(null);

  // Dados gerais
  const [nome, setNome] = useState("");
  const [prazoUrgente, setPrazoUrgente] = useState("");
  const [prazoNormal, setPrazoNormal] = useState("");
  const [salvandoGeral, setSalvandoGeral] = useState(false);
  const [erroGeral, setErroGeral] = useState<string | null>(null);
  const [okGeral, setOkGeral] = useState(false);

  // Categorias e torres
  const [novaCategoria, setNovaCategoria] = useState("");
  const [erroCategorias, setErroCategorias] = useState<string | null>(null);
  const [novaTorre, setNovaTorre] = useState("");
  const [erroTorres, setErroTorres] = useState<string | null>(null);

  // Unidades
  const [modoUnidade, setModoUnidade] = useState<"lote" | "uma">("lote");
  const [torreUnidade, setTorreUnidade] = useState("");
  const [nomeUnidade, setNomeUnidade] = useState("");
  const [andarInicial, setAndarInicial] = useState("1");
  const [andarFinal, setAndarFinal] = useState("");
  const [aptosPorAndar, setAptosPorAndar] = useState("1");
  const [prefixo, setPrefixo] = useState("Apto");
  const [salvandoUnidades, setSalvandoUnidades] = useState(false);
  const [erroUnidades, setErroUnidades] = useState<string | null>(null);
  const [okUnidades, setOkUnidades] = useState<string | null>(null);
  const [filtroTorre, setFiltroTorre] = useState("");
  const [buscaUnidade, setBuscaUnidade] = useState("");

  function carregar() {
    fetch("/api/condominio-config")
      .then((r) => r.json())
      .then((d) => {
        if (d.error) throw new Error(d.error);
        setDados(d);
        setNome(d.condominio.nome);
        setPrazoUrgente(String(d.condominio.prazoUrgenteHoras));
        setPrazoNormal(String(d.condominio.prazoNormalDias));
      })
      .catch((e) => setErroCarga(e.message || "Erro ao carregar as configurações."))
      .finally(() => setCarregando(false));
  }

  useEffect(carregar, []);

  const torresAtivas = useMemo(() => (dados?.torres ?? []).filter((t) => t.ativo), [dados]);

  const loteValido = useMemo(() => {
    const lote = {
      andarInicial: Number(andarInicial),
      andarFinal: Number(andarFinal),
      aptosPorAndar: Number(aptosPorAndar),
      prefixo,
    };
    if (!andarFinal) return { erro: null, nomes: [] as string[] };
    const erro = validarLoteUnidades(lote);
    return { erro, nomes: erro ? [] : gerarNomesUnidades(lote) };
  }, [andarInicial, andarFinal, aptosPorAndar, prefixo]);

  const unidadesFiltradas = useMemo(() => {
    const termo = buscaUnidade.trim().toLowerCase();
    return (dados?.unidades ?? []).filter(
      (u) =>
        (!filtroTorre || String(u.torre_id ?? "") === filtroTorre) &&
        (!termo || u.rotulo.toLowerCase().includes(termo))
    );
  }, [dados, filtroTorre, buscaUnidade]);

  async function salvarGeral(e: FormEvent) {
    e.preventDefault();
    setSalvandoGeral(true);
    setErroGeral(null);
    setOkGeral(false);
    try {
      await enviar("/api/condominio-config", "PUT", {
        nome,
        prazoUrgenteHoras: Number(prazoUrgente),
        prazoNormalDias: Number(prazoNormal),
      });
      setOkGeral(true);
      carregar();
    } catch (err) {
      setErroGeral(err instanceof Error ? err.message : "Erro ao salvar.");
    } finally {
      setSalvandoGeral(false);
    }
  }

  // Cria/renomeia/ativa um item e recarrega; o erro vai para o painel certo.
  async function acao(fn: () => Promise<unknown>, setErro: (m: string | null) => void) {
    setErro(null);
    try {
      await fn();
      carregar();
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Erro ao salvar.");
      throw err;
    }
  }

  async function adicionar(recurso: "categorias" | "torres", nomeItem: string, limpar: () => void, setErro: (m: string | null) => void) {
    try {
      await acao(() => enviar(`/api/condominio-config/${recurso}`, "POST", { nome: nomeItem }), setErro);
      limpar();
    } catch {
      /* erro já exibido */
    }
  }

  async function adicionarUnidades(e: FormEvent) {
    e.preventDefault();
    setSalvandoUnidades(true);
    setErroUnidades(null);
    setOkUnidades(null);
    try {
      const corpo =
        modoUnidade === "uma"
          ? { torreId: torreUnidade || null, nome: nomeUnidade }
          : {
              torreId: torreUnidade || null,
              andarInicial: Number(andarInicial),
              andarFinal: Number(andarFinal),
              aptosPorAndar: Number(aptosPorAndar),
              prefixo,
            };
      const r = await enviar("/api/condominio-config/unidades", "POST", corpo);
      setOkUnidades(
        `${r.criadas} unidade${r.criadas === 1 ? "" : "s"} cadastrada${r.criadas === 1 ? "" : "s"}` +
          (r.ignoradas > 0 ? ` (${r.ignoradas} já existia${r.ignoradas === 1 ? "" : "m"}).` : ".")
      );
      setNomeUnidade("");
      carregar();
    } catch (err) {
      setErroUnidades(err instanceof Error ? err.message : "Erro ao cadastrar unidades.");
    } finally {
      setSalvandoUnidades(false);
    }
  }

  const podeEditar = !!dados?.podeEditar;

  return (
    <>
      <section className="content-block">
        <div className="container">
          <span className="eyebrow">Gestão de Condomínio</span>
          <h1>Configurações</h1>
          <p className="lede">
            Dados do condomínio, prazos de atendimento, áreas comuns, categorias de chamado, torres e unidades.
          </p>

          {carregando && <p className="text-muted" style={{ marginTop: "2rem" }}>Carregando...</p>}
          <Erro texto={erroCarga} />

          {dados && (
            <>
              {/* Dados gerais e prazos */}
              <form className="risk-form" onSubmit={salvarGeral}>
                <fieldset className="form-section">
                  <legend>Condomínio e prazos</legend>
                  <div className="form-grid">
                    <div className="form-field form-field-wide">
                      <label htmlFor="nomeCondominio">Nome do condomínio</label>
                      <input id="nomeCondominio" value={nome} onChange={(e) => setNome(e.target.value)} disabled={!podeEditar} required />
                    </div>
                    <div className="form-field">
                      <label htmlFor="prazoUrgente">Prazo para chamados urgentes (horas)</label>
                      <input id="prazoUrgente" type="number" min={1} max={720} value={prazoUrgente}
                        onChange={(e) => setPrazoUrgente(e.target.value)} disabled={!podeEditar} required />
                    </div>
                    <div className="form-field">
                      <label htmlFor="prazoNormal">Prazo para chamados normais (dias)</label>
                      <input id="prazoNormal" type="number" min={1} max={90} value={prazoNormal}
                        onChange={(e) => setPrazoNormal(e.target.value)} disabled={!podeEditar} required />
                    </div>
                  </div>
                  <p className="field-helper">
                    Contados em tempo corrido a partir da abertura. Depois do prazo, o chamado aparece como
                    atrasado e os conselheiros são avisados. Prazos novos valem para chamados abertos daqui em diante.
                  </p>
                </fieldset>
                {podeEditar && (
                  <div className="form-actions">
                    <button type="submit" className="btn-primary" disabled={salvandoGeral}>
                      {salvandoGeral ? "Salvando..." : "Salvar"}
                    </button>
                    {okGeral && <span className="text-muted" style={{ fontSize: "0.85rem" }}>Salvo.</span>}
                  </div>
                )}
                <Erro texto={erroGeral} />
              </form>

              <AreasComuns />

              {/* Categorias */}
              <div className="dash-panel" style={{ marginTop: "2.5rem" }}>
                <div className="dash-panel-header">Categorias de chamado</div>
                <div className="dash-panel-body">
                  <p className="field-helper" style={{ marginTop: 0 }}>
                    O morador escolhe uma delas ao abrir o chamado. Categorias desativadas somem da abertura,
                    mas continuam nos chamados antigos.
                  </p>
                  <div className="dash-table-scroll">
                    <table className="dash-table">
                      <thead><tr><th>Categoria</th><th>Situação</th>{podeEditar && <th>Ações</th>}</tr></thead>
                      <tbody>
                        {dados.categorias.map((c) => (
                          <LinhaEditavel key={c.id} nome={c.nome} ativo={c.ativo} podeEditar={podeEditar}
                            onRenomear={(n) => acao(() => enviar(`/api/condominio-config/categorias/${c.id}`, "PATCH", { nome: n }), setErroCategorias)}
                            onAlternar={() => acao(() => enviar(`/api/condominio-config/categorias/${c.id}`, "PATCH", { ativo: !c.ativo }), setErroCategorias)} />
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {podeEditar && (
                    <form style={{ display: "flex", gap: "0.5rem", marginTop: "1rem", flexWrap: "wrap" }}
                      onSubmit={(e) => { e.preventDefault(); adicionar("categorias", novaCategoria, () => setNovaCategoria(""), setErroCategorias); }}>
                      <input value={novaCategoria} onChange={(e) => setNovaCategoria(e.target.value)}
                        placeholder="Nova categoria (ex.: Piscina)" aria-label="Nova categoria" style={{ maxWidth: "20rem" }} />
                      <button type="submit" className="btn-secondary">Adicionar</button>
                    </form>
                  )}
                  <Erro texto={erroCategorias} />
                </div>
              </div>

              {/* Torres */}
              <div className="dash-panel" style={{ marginTop: "2rem" }}>
                <div className="dash-panel-header">Torres / blocos</div>
                <div className="dash-panel-body">
                  <p className="field-helper" style={{ marginTop: 0 }}>
                    Opcional. Prédio de uma torre só não precisa cadastrar nada aqui. Com duas ou mais torres
                    ativas, a torre passa a aparecer nas unidades e nos filtros dos chamados.
                  </p>
                  {dados.torres.length > 0 && (
                    <div className="dash-table-scroll">
                      <table className="dash-table">
                        <thead><tr><th>Torre / bloco</th><th>Unidades ativas</th><th>Situação</th>{podeEditar && <th>Ações</th>}</tr></thead>
                        <tbody>
                          {dados.torres.map((t) => (
                            <LinhaEditavel key={t.id} nome={t.nome} ativo={t.ativo} podeEditar={podeEditar}
                              extra={<td>{t.unidades_ativas}</td>}
                              onRenomear={(n) => acao(() => enviar(`/api/condominio-config/torres/${t.id}`, "PATCH", { nome: n }), setErroTorres)}
                              onAlternar={() => acao(() => enviar(`/api/condominio-config/torres/${t.id}`, "PATCH", { ativo: !t.ativo }), setErroTorres)} />
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                  {podeEditar && (
                    <form style={{ display: "flex", gap: "0.5rem", marginTop: "1rem", flexWrap: "wrap" }}
                      onSubmit={(e) => { e.preventDefault(); adicionar("torres", novaTorre, () => setNovaTorre(""), setErroTorres); }}>
                      <input value={novaTorre} onChange={(e) => setNovaTorre(e.target.value)}
                        placeholder="Nova torre ou bloco (ex.: Torre A)" aria-label="Nova torre ou bloco" style={{ maxWidth: "20rem" }} />
                      <button type="submit" className="btn-secondary">Adicionar</button>
                    </form>
                  )}
                  <Erro texto={erroTorres} />
                </div>
              </div>

              {/* Unidades */}
              <div className="dash-panel" style={{ marginTop: "2rem" }}>
                <div className="dash-panel-header">
                  Unidades · {dados.unidades.filter((u) => u.ativo).length} ativas
                </div>
                <div className="dash-panel-body">
                  {podeEditar && (
                    <form className="risk-form" onSubmit={adicionarUnidades} style={{ marginTop: 0 }}>
                      <div className={cs.chips} role="group" aria-label="Como cadastrar" style={{ marginBottom: "1rem" }}>
                        <button type="button" className={`${cs.chip} ${modoUnidade === "lote" ? cs.chipAtivo : ""}`}
                          aria-pressed={modoUnidade === "lote"} onClick={() => setModoUnidade("lote")}>Várias de uma vez</button>
                        <button type="button" className={`${cs.chip} ${modoUnidade === "uma" ? cs.chipAtivo : ""}`}
                          aria-pressed={modoUnidade === "uma"} onClick={() => setModoUnidade("uma")}>Uma unidade</button>
                      </div>
                      <div className="form-grid">
                        {torresAtivas.length > 0 && (
                          <div className="form-field">
                            <label htmlFor="torreUnidade">Torre / bloco</label>
                            <select id="torreUnidade" value={torreUnidade} onChange={(e) => setTorreUnidade(e.target.value)}>
                              <option value="">Sem torre</option>
                              {torresAtivas.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}
                            </select>
                          </div>
                        )}
                        {modoUnidade === "uma" ? (
                          <div className="form-field">
                            <label htmlFor="nomeUnidade">Unidade</label>
                            <input id="nomeUnidade" value={nomeUnidade} onChange={(e) => setNomeUnidade(e.target.value)}
                              placeholder="Ex.: Apto 101, Cobertura, Loja 2" required />
                          </div>
                        ) : (
                          <>
                            <div className="form-field">
                              <label htmlFor="andarInicial">Do andar</label>
                              <input id="andarInicial" type="number" min={0} max={99} value={andarInicial} onChange={(e) => setAndarInicial(e.target.value)} required />
                            </div>
                            <div className="form-field">
                              <label htmlFor="andarFinal">Até o andar</label>
                              <input id="andarFinal" type="number" min={0} max={99} value={andarFinal} onChange={(e) => setAndarFinal(e.target.value)} required />
                            </div>
                            <div className="form-field">
                              <label htmlFor="aptosPorAndar">Apartamentos por andar</label>
                              <input id="aptosPorAndar" type="number" min={1} max={20} value={aptosPorAndar} onChange={(e) => setAptosPorAndar(e.target.value)} required />
                            </div>
                            <div className="form-field">
                              <label htmlFor="prefixo">Prefixo</label>
                              <input id="prefixo" value={prefixo} onChange={(e) => setPrefixo(e.target.value)} placeholder="Apto" />
                            </div>
                          </>
                        )}
                      </div>
                      {modoUnidade === "lote" && (
                        <p className="field-helper">
                          {loteValido.erro
                            ? loteValido.erro
                            : loteValido.nomes.length > 0
                              ? `Serão criadas ${loteValido.nomes.length} unidades: ${loteValido.nomes[0]}${loteValido.nomes.length > 1 ? ` … ${loteValido.nomes[loteValido.nomes.length - 1]}` : ""}. Unidades que já existem são ignoradas.`
                              : "Numeração por andar: 1º andar com 4 apartamentos gera 101, 102, 103 e 104."}
                        </p>
                      )}
                      <div className="form-actions">
                        <button type="submit" className="btn-primary"
                          disabled={salvandoUnidades || (modoUnidade === "lote" && (!!loteValido.erro || loteValido.nomes.length === 0))}>
                          {salvandoUnidades ? "Salvando..." : "Cadastrar"}
                        </button>
                        {okUnidades && <span className="text-muted" style={{ fontSize: "0.85rem" }}>{okUnidades}</span>}
                      </div>
                      <Erro texto={erroUnidades} />
                    </form>
                  )}

                  {dados.unidades.length === 0 ? (
                    <p className="text-muted" style={{ marginTop: "1.5rem" }}>Nenhuma unidade cadastrada ainda.</p>
                  ) : (
                    <>
                      <div className={cs.filtrosRapidos} style={{ marginTop: "1.5rem" }}>
                        <input type="search" value={buscaUnidade} onChange={(e) => setBuscaUnidade(e.target.value)}
                          placeholder="Buscar unidade" aria-label="Buscar unidade" style={{ maxWidth: "14rem" }} />
                        {dados.torres.length > 0 && (
                          <select className={cs.filtroSelect} value={filtroTorre} onChange={(e) => setFiltroTorre(e.target.value)} aria-label="Filtrar por torre">
                            <option value="">Todas as torres</option>
                            {dados.torres.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}
                          </select>
                        )}
                        <span className="text-muted" style={{ fontSize: "0.85rem" }}>{unidadesFiltradas.length} unidade(s)</span>
                      </div>
                      <div className="dash-table-scroll" style={{ maxHeight: "28rem", overflowY: "auto" }}>
                        <table className="dash-table">
                          <thead><tr><th>Unidade</th>{dados.torres.length > 0 && <th>Torre / bloco</th>}<th>Situação</th>{podeEditar && <th>Ações</th>}</tr></thead>
                          <tbody>
                            {unidadesFiltradas.map((u) => (
                              <LinhaEditavel key={u.id} nome={u.nome} ativo={u.ativo} podeEditar={podeEditar}
                                extra={dados.torres.length > 0 ? <td>{u.torre || "—"}</td> : undefined}
                                onRenomear={(n) => acao(() => enviar(`/api/condominio-config/unidades/${u.id}`, "PATCH", { nome: n }), setErroUnidades)}
                                onAlternar={() => acao(() => enviar(`/api/condominio-config/unidades/${u.id}`, "PATCH", { ativo: !u.ativo }), setErroUnidades)} />
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      </section>
      <Footer />
    </>
  );
}
