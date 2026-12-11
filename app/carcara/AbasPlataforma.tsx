"use client";

import { useState } from "react";
import s from "./carcara.module.css";

// Abas da seção "Plataforma": as cinco etapas do ciclo, cada uma com uma
// tela ilustrativa (HTML, dados fictícios) e um número de apoio.

type Etapa = {
  id: string;
  aba: string;
  titulo: string;
  texto: string;
  numero: string;
  numeroRotulo: string;
  tela: React.ReactNode;
};

const ETAPAS: Etapa[] = [
  {
    id: "identificar",
    aba: "Identificar",
    titulo: "Cenários claros desde o cadastro",
    texto: "O risco nasce no formato evento, causa e consequência, ligado a um ativo, a uma unidade e a um dono. Enquanto você digita, o Carcará mostra riscos parecidos já registrados.",
    numero: "1 tela",
    numeroRotulo: "para cadastrar, com catálogo de cenários sugeridos",
    tela: (
      <div className={s.tela}>
        <div className={s.telaTitulo}>Cadastrar risco</div>
        <div className={s.campo}>
          <span>Cenário</span>
          <div className={s.campoValor}>Vazamento de dados de alunos devido a bucket público, resultando em sanção da ANPD</div>
        </div>
        <div className={s.campoLinha}>
          <div className={s.campo}><span>Unidade</span><div className={s.campoValor}>Gerência de Infraestrutura</div></div>
          <div className={s.campo}><span>Ativo afetado</span><div className={s.campoValor}>Portal acadêmico</div></div>
        </div>
        <div className={s.alertaParecido}>2 riscos parecidos já cadastrados · RSK-014, RSK-033</div>
      </div>
    ),
  },
  {
    id: "avaliar",
    aba: "Avaliar",
    titulo: "Inerente, residual e apetite",
    texto: "Probabilidade e impacto antes e depois dos controles, com a eficácia de cada controle pesando no residual. O que fica acima da tolerância aprovada ganha destaque imediato.",
    numero: "5×5",
    numeroRotulo: "matriz de probabilidade e impacto com faixas da política",
    tela: (
      <div className={s.tela}>
        <div className={s.telaTitulo}>RSK-027 · Avaliação</div>
        <div className={s.avaliacao}>
          <div><span>Inerente</span><b className={s.nivelCritico}>Crítico · 20</b></div>
          <div className={s.seta} aria-hidden="true">→</div>
          <div><span>Residual</span><b className={s.nivelAlto}>Alto · 12</b></div>
        </div>
        <div className={s.campo}>
          <span>Controles</span>
          <div className={s.controles}>
            <i>MFA nos acessos administrativos · eficaz</i>
            <i>Revisão trimestral de permissões · parcial</i>
          </div>
        </div>
        <div className={s.alertaTolerancia}>Acima da tolerância aprovada (versão 3 do apetite)</div>
      </div>
    ),
  },
  {
    id: "tratar",
    aba: "Tratar",
    titulo: "Planos de ação com prazo e dono",
    texto: "Mitigar, transferir, evitar ou aceitar. Cada plano tem responsável, prazo e evidência esperada, e as ações atrasadas sobem sozinhas para o acompanhamento.",
    numero: "4 respostas",
    numeroRotulo: "ao risco, com aceitação formal por carta de risco",
    tela: (
      <div className={s.tela}>
        <div className={s.telaTitulo}>Planos de ação · RSK-027</div>
        {[
          ["Bloquear buckets públicos por política", "Concluído", s.statusOk],
          ["Classificar dados do portal acadêmico", "Em andamento", s.statusAndamento],
          ["Treinar equipe de desenvolvimento", "Atrasado", s.statusAtraso],
        ].map(([t, st, c]) => (
          <div key={t} className={s.planoLinha}>
            <span>{t}</span>
            <b className={c}>{st}</b>
          </div>
        ))}
      </div>
    ),
  },
  {
    id: "auditar",
    aba: "Auditar",
    titulo: "Mitigado só com evidência validada",
    texto: "Plano encerrado vai para a fila de auditoria. Conforme exige evidência e aprovação; Não conforme exige motivo e reabre o plano. O risco só vira Mitigado com todos os planos Conforme.",
    numero: "4 olhos",
    numeroRotulo: "quem executa o plano não o audita: segregação de funções por perfil",
    tela: (
      <div className={s.tela}>
        <div className={s.telaTitulo}>Fila de auditoria</div>
        <div className={s.planoLinha}><span>PA-088 · Bloquear buckets públicos</span><b className={s.statusOk}>Conforme</b></div>
        <div className={s.planoLinha}><span>PA-091 · Revisar regras de firewall</span><b className={s.statusAtraso}>Não conforme</b></div>
        <div className={s.campo}>
          <span>Motivo</span>
          <div className={s.campoValor}>Evidência é de outro ambiente; plano reaberto.</div>
        </div>
      </div>
    ),
  },
  {
    id: "reportar",
    aba: "Reportar",
    titulo: "O relatório que a diretoria lê",
    texto: "Recomendações priorizadas, matriz, tendências de 12 meses, riscos acima do apetite e situação dos planos, por portfólio, unidade, localidade ou projeto, pronto para PDF.",
    numero: "12 meses",
    numeroRotulo: "de tendência a partir da foto mensal dos indicadores",
    tela: (
      <div className={s.tela}>
        <div className={s.telaTitulo}>Relatório Executivo de Riscos</div>
        <ol className={s.recomendacoes}>
          <li><b>Agir já</b> Definir tratamento para 3 riscos acima da tolerância</li>
          <li><b>Agir já</b> Reavaliar 3 riscos com indicadores no vermelho</li>
          <li><b className={s.recomendacaoPlanejar}>Planejar</b> Revisar 4 riscos com revisão vencida</li>
        </ol>
        <svg viewBox="0 0 300 70" className={s.tendencia} role="img" aria-label="Tendência de queda de riscos críticos e altos em doze meses">
          <polyline points="0,14 27,18 54,16 81,24 108,26 135,32 162,30 189,38 216,44 243,46 270,52 300,56" fill="none" stroke="#e8590c" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
        </svg>
      </div>
    ),
  },
];

export default function AbasPlataforma() {
  const [ativa, setAtiva] = useState(ETAPAS[0].id);
  const etapa = ETAPAS.find((e) => e.id === ativa) ?? ETAPAS[0];

  function teclado(e: React.KeyboardEvent, i: number) {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const prox = (i + (e.key === "ArrowRight" ? 1 : -1) + ETAPAS.length) % ETAPAS.length;
    setAtiva(ETAPAS[prox].id);
    document.getElementById(`aba-${ETAPAS[prox].id}`)?.focus();
  }

  return (
    <div className={s.abas}>
      <div role="tablist" aria-label="Etapas do ciclo de riscos" className={s.abasLista}>
        {ETAPAS.map((e, i) => (
          <button
            key={e.id}
            id={`aba-${e.id}`}
            role="tab"
            type="button"
            aria-selected={e.id === ativa}
            aria-controls={`painel-${e.id}`}
            tabIndex={e.id === ativa ? 0 : -1}
            className={`${s.aba} ${e.id === ativa ? s.abaAtiva : ""}`}
            onClick={() => setAtiva(e.id)}
            onKeyDown={(ev) => teclado(ev, i)}
          >
            <span className={s.abaNumero}>{String(i + 1).padStart(2, "0")}</span>
            {e.aba}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`painel-${etapa.id}`} aria-labelledby={`aba-${etapa.id}`} className={s.painel} key={etapa.id}>
        <div className={s.painelTexto}>
          <h3>{etapa.titulo}</h3>
          <p>{etapa.texto}</p>
        </div>
        <div className={s.painelTela}>{etapa.tela}</div>
        <div className={s.painelNumero}>
          <strong>{etapa.numero}</strong>
          <span>{etapa.numeroRotulo}</span>
        </div>
      </div>
    </div>
  );
}
