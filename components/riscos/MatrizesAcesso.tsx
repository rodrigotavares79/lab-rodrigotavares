"use client";

import {
  ALCADA_ACEITACAO,
  ALCADA_APETITE,
  MATRIZ_PERMISSOES,
  PERFIS_ATRIBUIVEIS,
  ROTULO_PERFIL_RISCOS,
  type PerfilRiscos,
  type PermissoesRiscos,
} from "@/lib/perfisRiscos";
import { CONFLITOS_PERMISSAO, REGRAS_SOD, perfisEmConflito } from "@/lib/sodRiscos";

// B37 · Matrizes RBAC (perfil × permissão e alçadas) e SoD (segregação de
// funções), no fim de Usuários e perfis. Geradas a partir de
// lib/perfisRiscos.ts e lib/sodRiscos.ts: o que aparece aqui é o que o
// sistema aplica.

const PERMISSOES: { chave: keyof PermissoesRiscos; nome: string; libera: string }[] = [
  { chave: "ler", nome: "Ler", libera: "Consultar riscos, planos, indicadores, assessments e relatórios." },
  { chave: "editarRiscos", nome: "Editar riscos", libera: "Cadastrar, importar e reavaliar riscos, fatores, KRIs, cenários, ativos e assessments; propor o apetite; pedir inclusão de cadastros." },
  { chave: "editarPlanos", nome: "Editar planos", libera: "Criar e editar planos de ação, ações e evidências." },
  { chave: "verAuditoria", nome: "Ver auditoria", libera: "Fila e relatório de auditoria, trilha de alterações." },
  { chave: "auditar", nome: "Auditar", libera: "Classificar planos como Conforme / Não conforme; revisar assessments." },
  { chave: "gerirUsuarios", nome: "Gerir usuários e cadastros", libera: "Usuários e perfis e todos os cadastros da Administração; decidir pedidos de inclusão." },
];

const DECISOES: { nome: string; perfis: PerfilRiscos[] }[] = [
  { nome: "Aprovar aceitação — risco Baixo ou Médio", perfis: ALCADA_ACEITACAO["Baixo"] },
  { nome: "Aprovar aceitação — risco Alto", perfis: ALCADA_ACEITACAO["Alto"] },
  { nome: "Aprovar aceitação — risco Crítico", perfis: ALCADA_ACEITACAO["Crítico"] },
  { nome: "Aprovar o apetite e a tolerância", perfis: ALCADA_APETITE },
  { nome: "Conceder ou alterar o perfil Administrador", perfis: ["administrador"] },
];

const celula = (sim: boolean, chave: string) => (
  <td key={chave} style={{ textAlign: "center", fontWeight: 700, color: sim ? "var(--success)" : "var(--text-muted)" }} aria-label={sim ? "Sim" : "Não"}>
    {sim ? "✓" : "—"}
  </td>
);

export default function MatrizesAcesso() {
  const cab = (
    <tr>
      <th style={{ minWidth: "14rem" }}>Permissão</th>
      {PERFIS_ATRIBUIVEIS.map((p) => (
        <th key={p} style={{ textAlign: "center", whiteSpace: "nowrap" }}>{ROTULO_PERFIL_RISCOS[p]}</th>
      ))}
    </tr>
  );

  return (
    <>
      <div className="dash-panel" style={{ marginTop: "1.5rem" }} id="matriz-rbac">
        <div className="dash-panel-header">Matriz RBAC — perfis e permissões</div>
        <div className="dash-panel-body">
          <p className="text-muted" style={{ marginTop: 0, fontSize: "0.88rem" }}>
            O acesso é por perfil: cada pessoa tem um perfil, e o perfil define as permissões. Toda permissão é conferida também no
            servidor. Esta tabela é gerada a partir das regras do sistema.
          </p>
          <div className="dash-table-scroll">
            <table className="dash-table">
              <thead>{cab}</thead>
              <tbody>
                {PERMISSOES.map((x) => (
                  <tr key={x.chave}>
                    <td style={{ whiteSpace: "normal" }}>
                      <strong>{x.nome}</strong>
                      <div className="text-muted" style={{ fontSize: "0.75rem" }}>{x.libera}</div>
                    </td>
                    {PERFIS_ATRIBUIVEIS.map((p) => celula(MATRIZ_PERMISSOES[p][x.chave], p))}
                  </tr>
                ))}
                <tr>
                  <td colSpan={PERFIS_ATRIBUIVEIS.length + 1} style={{ fontWeight: 700, background: "var(--surface)" }}>Alçadas de decisão</td>
                </tr>
                {DECISOES.map((d) => (
                  <tr key={d.nome}>
                    <td style={{ whiteSpace: "normal" }}><strong>{d.nome}</strong></td>
                    {PERFIS_ATRIBUIVEIS.map((p) => celula(d.perfis.includes(p), p))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="field-helper">
            Sem acesso: conta do lab sem perfil no Gestão de Riscos. As alçadas valem para o nível atual do risco; mesmo com alçada,
            as regras de segregação abaixo se aplicam.
          </p>
        </div>
      </div>

      <div className="dash-panel" style={{ marginTop: "1.5rem" }} id="matriz-sod">
        <div className="dash-panel-header">Matriz SoD — segregação de funções</div>
        <div className="dash-panel-body">
          <p className="text-muted" style={{ marginTop: 0, fontSize: "0.88rem" }}>
            Funções que a mesma pessoa não acumula na mesma transação, mesmo quando o perfil permite as duas. O bloqueio é feito pelo
            sistema, e as tentativas ficam registradas onde indicado.
          </p>
          <div className="dash-table-scroll">
            <table className="dash-table">
              <thead>
                <tr>
                  <th>Função</th>
                  <th>Conflita com</th>
                  <th>O que o sistema faz</th>
                  <th>Controle</th>
                  <th>Registro da tentativa</th>
                </tr>
              </thead>
              <tbody>
                {REGRAS_SOD.map((r) => (
                  <tr key={r.funcaoA + r.funcaoB}>
                    <td style={{ whiteSpace: "normal", minWidth: "12rem" }}>{r.funcaoA}</td>
                    <td style={{ whiteSpace: "normal", minWidth: "12rem" }}>{r.funcaoB}</td>
                    <td style={{ whiteSpace: "normal", minWidth: "14rem" }}>{r.regra}</td>
                    <td style={{ whiteSpace: "normal", minWidth: "12rem" }} className="text-muted">{r.controle}</td>
                    <td style={{ whiteSpace: "normal", minWidth: "10rem" }} className="text-muted">{r.registro ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <h3 style={{ fontSize: "1rem", margin: "1.25rem 0 0.5rem" }}>Conflitos no nível do perfil</h3>
          <div className="dash-table-scroll">
            <table className="dash-table">
              <thead>
                <tr>
                  <th>Permissões em conflito</th>
                  <th>Por quê</th>
                  <th>Perfis que acumulam</th>
                  <th>Controle compensatório</th>
                </tr>
              </thead>
              <tbody>
                {CONFLITOS_PERMISSAO.map((c) => {
                  const perfis = perfisEmConflito(MATRIZ_PERMISSOES, PERFIS_ATRIBUIVEIS, c.a, c.b);
                  const nome = (k: string) => PERMISSOES.find((x) => x.chave === k)?.nome ?? k;
                  return (
                    <tr key={c.a + c.b}>
                      <td style={{ whiteSpace: "nowrap" }}><strong>{nome(c.a)}</strong> × <strong>{nome(c.b)}</strong></td>
                      <td style={{ whiteSpace: "normal", minWidth: "14rem" }}>{c.motivo}</td>
                      <td style={{ color: perfis.length ? "var(--warning-text)" : "var(--success)", fontWeight: 600 }}>
                        {perfis.length ? perfis.map((p) => ROTULO_PERFIL_RISCOS[p]).join(", ") : "Nenhum"}
                      </td>
                      <td style={{ whiteSpace: "normal", minWidth: "14rem" }} className="text-muted">{c.compensacao}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="field-helper">
            O Administrador acumula permissões para operar a demonstração; em produção, restrinja o perfil a poucas pessoas e
            acompanhe as mudanças de perfil na trilha de auditoria.
          </p>
        </div>
      </div>
    </>
  );
}
