"use client";

import { useEffect, useState, FormEvent } from "react";
import Footer from "@/components/Footer";
import cs from "../condominio/condominio.module.css";

type Condominio = {
  id: number; nome: string; ativo: boolean; criado_em: string; membros: number; unidades: number;
  chamados_abertos: number; sindico: string | null; participo: boolean;
};

async function enviar(url: string, method: string, corpo: unknown) {
  const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || "Não foi possível concluir.");
  return body;
}

export default function Plataforma() {
  const [condominios, setCondominios] = useState<Condominio[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [nome, setNome] = useState("");
  const [sindicoEmail, setSindicoEmail] = useState("");
  const [criando, setCriando] = useState(false);
  const [importando, setImportando] = useState<number | null>(null);

  function carregar() {
    fetch("/api/condominio-plataforma")
      .then((r) => r.json())
      .then((d) => {
        if (d.error) throw new Error(d.error);
        setCondominios(d.condominios || []);
      })
      .catch((e) => setErro(e.message))
      .finally(() => setCarregando(false));
  }
  useEffect(carregar, []);

  async function criar(e: FormEvent) {
    e.preventDefault();
    setCriando(true);
    setErro(null);
    setAviso(null);
    try {
      const r = await enviar("/api/condominio-plataforma", "POST", { nome, sindicoEmail });
      setAviso(`Condomínio criado. ${r.convite === "convidado" ? `Convite enviado para ${sindicoEmail}.` : `${sindicoEmail} já tem conta no Lab e passa a ver o condomínio novo.`}`);
      setNome("");
      setSindicoEmail("");
      carregar();
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Erro ao criar.");
    } finally {
      setCriando(false);
    }
  }

  async function importar(id: number) {
    setImportando(id);
    setErro(null);
    setAviso(null);
    try {
      const r = await enviar("/api/condominio-plataforma/importar", "POST", { condominioId: id });
      setAviso(
        `Importação concluída: ${r.importados} pessoa(s) vinculada(s), ${r.jaExistiam} já estavam, ${r.semUnidade} sem unidade identificada.` +
          (r.rebaixados?.length ? ` Entraram como condômino por já existir o papel: ${r.rebaixados.join("; ")}.` : "")
      );
      carregar();
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Erro ao importar.");
    } finally {
      setImportando(null);
    }
  }

  async function alternar(c: Condominio) {
    setErro(null);
    try {
      await enviar(`/api/condominio-plataforma/${c.id}`, "PATCH", { ativo: !c.ativo });
      carregar();
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Erro ao alterar.");
    }
  }

  return (
    <>
      <section className="content-block">
        <div className="container">
          <span className="eyebrow">Gestão de Condomínio</span>
          <h1>Plataforma</h1>
          <p className="lede">Condomínios atendidos pelo sistema. Crie um condomínio e indique o síndico; ele configura o resto.</p>
          <p style={{ marginTop: "0.5rem" }}><a href="/condominio">← Voltar ao condomínio</a></p>

          {aviso && (
            <div className="success-banner"><span className="success-icon">✓</span><span className="success-text"><strong>{aviso}</strong></span></div>
          )}
          {erro && (
            <div className="error-banner"><span className="success-icon error-icon">!</span><span className="success-text">{erro}</span></div>
          )}

          <form className="risk-form" onSubmit={criar}>
            <fieldset className="form-section">
              <legend>Novo condomínio</legend>
              <div className="form-grid">
                <div className="form-field">
                  <label htmlFor="nomeCond">Nome</label>
                  <input id="nomeCond" value={nome} onChange={(e) => setNome(e.target.value)} required maxLength={80} placeholder="Ex.: Residencial Jardim das Flores" />
                </div>
                <div className="form-field">
                  <label htmlFor="sindicoEmail">E-mail do síndico</label>
                  <input id="sindicoEmail" type="email" value={sindicoEmail} onChange={(e) => setSindicoEmail(e.target.value)} required />
                </div>
              </div>
              <p className="field-helper">
                O condomínio nasce com as categorias padrão de chamado. Se o síndico ainda não tiver conta no Lab, recebe convite por e-mail.
              </p>
            </fieldset>
            <div className="form-actions">
              <button type="submit" className="btn-primary" disabled={criando}>{criando ? "Criando..." : "Criar condomínio"}</button>
            </div>
          </form>

          <div className="dash-panel" style={{ marginTop: "2rem" }}>
            <div className="dash-panel-header">Condomínios</div>
            <div className="dash-panel-body">
              {carregando ? <p className="text-muted">Carregando...</p> : (
                <div className="dash-table-scroll">
                  <table className="dash-table">
                    <thead><tr><th>Condomínio</th><th>Síndico</th><th>Pessoas</th><th>Unidades</th><th>Chamados abertos</th><th>Situação</th><th /></tr></thead>
                    <tbody>
                      {condominios.map((c) => (
                        <tr key={c.id} className={c.ativo ? undefined : cs.linhaInativa}>
                          <td>{c.nome}{c.participo && <span className="text-muted"> (você participa)</span>}</td>
                          <td style={{ whiteSpace: "normal" }}>{c.sindico ?? "—"}</td>
                          <td>{c.membros}</td>
                          <td>{c.unidades}</td>
                          <td>{c.chamados_abertos}</td>
                          <td><span className={`${cs.situacao} ${c.ativo ? cs.situacaoAtivo : cs.situacaoInativo}`}>{c.ativo ? "Ativo" : "Inativo"}</span></td>
                          <td>
                            <div className={cs.acoesLinha}>
                              <button type="button" className={cs.acaoTabela} disabled={importando !== null} onClick={() => importar(c.id)}
                                title="Traz para este condomínio as pessoas cadastradas no formato antigo (perfil e unidade no Clerk)">
                                {importando === c.id ? "Importando..." : "Importar usuários atuais"}
                              </button>
                              <button type="button" className={cs.acaoTabela} onClick={() => alternar(c)}>{c.ativo ? "Desativar" : "Reativar"}</button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <p className="field-helper" style={{ marginBottom: 0 }}>
                &ldquo;Importar usuários atuais&rdquo; é para a mudança de versão: traz quem foi cadastrado antes, quando perfil e unidade ficavam no Clerk. Use só no condomínio onde essas pessoas moram.
              </p>
            </div>
          </div>
        </div>
      </section>
      <Footer />
    </>
  );
}
