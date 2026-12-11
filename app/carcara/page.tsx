import type { Metadata } from "next";
import { Archivo_Black } from "next/font/google";
import { IconeCarcara } from "@/components/riscos/MarcaCarcara";
import AbasPlataforma from "./AbasPlataforma";
import s from "./carcara.module.css";

// Página pública de apresentação do Carcará (sem login, ver proxy.ts).
// Não lê o banco: as telas são ilustrações em HTML e os números são os da
// base de demonstração, com dados fictícios.

const fonteMarca = Archivo_Black({ subsets: ["latin"], weight: "400", variable: "--font-marca", display: "swap" });

export const metadata: Metadata = {
  title: "Carcará — Gestão de Riscos de TI",
  description: "Identifique, avalie, trate e reporte riscos de TI com método: matriz 5×5, exposição em reais, KRIs, apetite a risco e auditoria dos planos de ação.",
  icons: { icon: "/seguranca/gestao-de-riscos/icon.svg" },
};

const ENTRAR = "/seguranca/gestao-de-riscos";

const NUMEROS = [
  { valor: "39", rotulo: "riscos ativos acompanhados" },
  { valor: "13", rotulo: "riscos críticos e altos em acompanhamento" },
  { valor: "R$ 2,9 mi", rotulo: "de perda anual esperada calculada" },
  { valor: "70%", rotulo: "meta trimestral de mitigação dos críticos e altos" },
];

const PERFIS = [
  {
    cor: s.perfilUrucum,
    titulo: "Analista de GRC",
    texto: "Cadastra riscos com cenário estruturado, conduz assessments e acompanha os planos de ação de ponta a ponta.",
    destaque: "Cadastro guiado",
    detalhe: "com alerta de riscos parecidos já registrados",
  },
  {
    cor: s.perfilBico,
    titulo: "Dono do risco",
    texto: "Decide o tratamento, aceita formalmente quando faz sentido e recebe os prazos que vencem na sua área.",
    destaque: "Aceitação formal",
    detalhe: "com carta de risco e validade definida",
  },
  {
    cor: s.perfilAreia,
    titulo: "Auditoria",
    texto: "Valida as evidências de cada plano encerrado: Conforme fecha, Não conforme reabre com motivo obrigatório.",
    destaque: "Mitigado só com prova",
    detalhe: "todos os planos precisam estar Conforme",
  },
  {
    cor: s.perfilCarvao,
    titulo: "Diretoria",
    texto: "Recebe um relatório executivo pronto: recomendações priorizadas, matriz de calor e tendência de 12 meses.",
    destaque: "Um relatório, uma página",
    detalhe: "por portfólio, unidade, localidade ou projeto",
  },
];

const RECURSOS = [
  { titulo: "Importação em lote", texto: "Riscos, ativos, unidades e projetos entram por planilha CSV, com validação linha a linha." },
  { titulo: "Relatórios em PDF", texto: "Relatório executivo e de assessment prontos para imprimir, com data de referência." },
  { titulo: "Avisos por e-mail", texto: "Confirmação automática a cada risco cadastrado, como comprovante do registro." },
  { titulo: "Perfis de acesso", texto: "Leitura, edição, auditoria e administração separadas, com segregação de funções." },
  { titulo: "Organograma real", texto: "Cada risco ligado a uma unidade organizacional e a uma localidade, com consolidação por nível." },
  { titulo: "Histórico mensal", texto: "Uma foto dos indicadores por mês alimenta as tendências e o relatório executivo." },
];

const REFERENCIAS = [
  { sigla: "ISO/IEC 27001:2022", texto: "Base do programa de segurança e da avaliação de controles." },
  { sigla: "ISO/IEC 27005 · ISO 31000", texto: "Ciclo de identificação, análise, avaliação e tratamento de riscos." },
  { sigla: "NIST CSF 2.0 · SP 800-30", texto: "Funções do framework e método de avaliação de riscos." },
  { sigla: "CIS Controls v8.1", texto: "Controles sugeridos por cenário e mapa de conformidade." },
];

export default function PaginaCarcara() {
  return (
    <div className={`carcara-landing ${s.pagina} ${fonteMarca.variable}`}>
      <header className={s.topo}>
        <div className={s.topoInterno}>
          <a href="#inicio" className={s.marca} aria-label="Carcará, voltar ao topo">
            <IconeCarcara tamanho={34} />
            <span>CARCARÁ</span>
          </a>
          <nav className={s.navegacao} aria-label="Seções da página">
            <a href="#plataforma">Plataforma</a>
            <a href="#destaques">Destaques</a>
            <a href="#perfis">Para quem</a>
            <a href="#metodo">Método</a>
          </nav>
          <div className={s.topoAcoes}>
            <a href="#plataforma" className={s.linkTopo}>Ver como funciona</a>
            <a href={ENTRAR} className={s.botaoEscuro}>Entrar</a>
          </div>
        </div>
      </header>

      <main id="inicio">
        {/* 1. Abertura */}
        <section className={s.abertura}>
          <div className={s.aberturaTexto}>
            <p className={s.sobretitulo}>Gestão de Riscos de TI</p>
            <h1 className={s.tituloAbertura}>
              Enxergue do alto. <em>Aja antes</em> do incidente.
            </h1>
            <p className={s.lede}>
              O Carcará organiza o ciclo completo de riscos de TI, do cenário identificado à evidência auditada, com método
              qualitativo e quantitativo e um relatório que a diretoria lê em minutos.
            </p>
            <div className={s.acoes}>
              <a href={ENTRAR} className={s.botaoUrucum}>Entrar no sistema</a>
              <a href="#plataforma" className={s.botaoContorno}>Ver como funciona</a>
            </div>
            <p className={s.alinhado}>Alinhado a ISO/IEC 27001, ISO 31000, NIST CSF 2.0 e CIS Controls v8.1</p>
          </div>
          <div className={s.aberturaArte} aria-hidden="true">
            <div className={s.radar}>
              <span className={s.anel} />
              <span className={s.anel} />
              <span className={s.anel} />
              <span className={s.varredura} />
              <span className={`${s.ponto} ${s.pontoCritico}`} style={{ top: "18%", left: "62%" }} />
              <span className={`${s.ponto} ${s.pontoAlto}`} style={{ top: "70%", left: "24%" }} />
              <span className={`${s.ponto} ${s.pontoMedio}`} style={{ top: "32%", left: "16%" }} />
              <span className={`${s.ponto} ${s.pontoBaixo}`} style={{ top: "78%", left: "70%" }} />
              <span className={`${s.ponto} ${s.pontoAlto}`} style={{ top: "48%", left: "86%" }} />
              <div className={s.radarIcone}>
                <IconeCarcara tamanho={200} />
              </div>
            </div>
          </div>
        </section>

        {/* 2. Números */}
        <section className={s.numeros} aria-labelledby="titulo-numeros">
          <h2 id="titulo-numeros" className={s.numerosTitulo}>A base de demonstração, hoje</h2>
          <div className={s.numerosGrade}>
            {NUMEROS.map((n) => (
              <div key={n.rotulo} className={s.numero}>
                <strong>{n.valor}</strong>
                <span>{n.rotulo}</span>
              </div>
            ))}
          </div>
          <p className={s.nota}>Números da base de demonstração, com dados fictícios, em dezembro de 2026.</p>
        </section>

        {/* 3. Plataforma em abas */}
        <section id="plataforma" className={s.plataforma}>
          <h2 className={s.tituloEscuro}>
            Um ciclo só, do risco <em>identificado</em> ao <em>mitigado</em>
          </h2>
          <AbasPlataforma />
        </section>

        {/* 4. Destaques */}
        <section id="destaques" className={s.destaques}>
          <h2 className={s.tituloSecao}>
            Método que <em>aguenta</em> a reunião de diretoria
          </h2>

          <article className={s.destaque}>
            <div className={s.destaqueTexto}>
              <p className={s.sobretitulo}>Avaliar</p>
              <h3>Matriz 5×5 com risco inerente e residual</h3>
              <p>
                Probabilidade e impacto em escala de cinco níveis, antes e depois dos controles. O apetite e a tolerância
                aprovados aparecem como faixa na matriz, e o que passa do limite é sinalizado na hora.
              </p>
            </div>
            <div className={s.cartaoMock}>
              <MatrizIlustracao />
            </div>
          </article>

          <article className={`${s.destaque} ${s.destaqueInvertido}`}>
            <div className={s.destaqueTexto}>
              <p className={s.sobretitulo}>Quantificar</p>
              <h3>Exposição em reais, não só em cores</h3>
              <p>
                Frequência e perda estimadas em mínimo, mais provável e máximo, com média PERT. O resultado é uma perda anual
                esperada que conversa com orçamento e com a decisão de investir em controle.
              </p>
            </div>
            <div className={s.cartaoMock}>
              <div className={s.exposicao}>
                <span className={s.mockRotulo}>Perda anual esperada · RSK-027</span>
                <strong>R$ 412 mil</strong>
                <div className={s.faixaPert}>
                  <span style={{ left: "8%" }}>mín. R$ 90 mil</span>
                  <span className={s.faixaPertMeio} style={{ left: "38%" }} />
                  <span style={{ right: "4%" }}>máx. R$ 1,4 mi</span>
                </div>
                <div className={s.exposicaoLinhas}>
                  <span>Frequência média</span><b>1,8 por ano</b>
                  <span>Perda média por evento</span><b>R$ 229 mil</b>
                  <span>Tolerância da organização</span><b className={s.textoPerigo}>R$ 300 mil</b>
                </div>
              </div>
            </div>
          </article>

          <article className={s.destaque}>
            <div className={s.destaqueTexto}>
              <p className={s.sobretitulo}>Monitorar</p>
              <h3>KRIs que antecipam a revisão do risco</h3>
              <p>
                Cada indicador tem limites verde, amarelo e vermelho. Quando a medição mais recente cai no vermelho, o
                Carcará antecipa a revisão do risco vinculado, sem depender de alguém lembrar.
              </p>
            </div>
            <div className={s.cartaoMock}>
              <div className={s.kri}>
                <div className={s.kriTopo}>
                  <span className={s.mockRotulo}>KRI-003 · Patches críticos atrasados</span>
                  <span className={s.seloVermelho}>vermelho</span>
                </div>
                <svg viewBox="0 0 300 120" className={s.kriGrafico} role="img" aria-label="Gráfico de linha subindo da faixa verde para a vermelha ao longo de seis meses">
                  <rect x="0" y="0" width="300" height="40" fill="#fbe9ea" />
                  <rect x="0" y="40" width="300" height="35" fill="#fbf1dc" />
                  <rect x="0" y="75" width="300" height="45" fill="#e7f3ec" />
                  <polyline points="10,98 66,92 122,84 178,70 234,52 290,28" fill="none" stroke="#1f1a17" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
                  <circle cx="290" cy="28" r="6" fill="#b42330" />
                </svg>
                <p className={s.kriAviso}>Revisão do risco RSK-041 antecipada para esta semana.</p>
              </div>
            </div>
          </article>

          <article className={`${s.destaque} ${s.destaqueInvertido}`}>
            <div className={s.destaqueTexto}>
              <p className={s.sobretitulo}>Diagnosticar</p>
              <h3>Assessments sob demanda</h3>
              <p>
                Questionário por ambiente ou projeto, com nível de maturidade por pergunta. Cada lacuna vira um achado e pode
                virar risco cadastrado, com o relatório do assessment pronto para enviar à área.
              </p>
            </div>
            <div className={s.cartaoMock}>
              <div className={s.assessment}>
                <span className={s.mockRotulo}>ASM-012 · Ambiente de nuvem</span>
                {[
                  ["Gestão de identidades", 4],
                  ["Registro de eventos", 2],
                  ["Backup e restauração", 3],
                  ["Gestão de vulnerabilidades", 1],
                ].map(([t, n]) => (
                  <div key={t as string} className={s.maturidade}>
                    <span>{t}</span>
                    <span className={s.maturidadeBarra}>
                      {[1, 2, 3, 4, 5].map((i) => (
                        <i key={i} className={i <= (n as number) ? s.maturidadeCheia : undefined} />
                      ))}
                    </span>
                  </div>
                ))}
                <p className={s.assessmentRodape}>2 achados viraram riscos cadastrados</p>
              </div>
            </div>
          </article>
        </section>

        {/* 5. Perfis */}
        <section id="perfis" className={s.perfis}>
          <h2 className={s.tituloSecao}>
            Cada papel vê <em>o que precisa</em>
          </h2>
          <div className={s.perfisGrade}>
            {PERFIS.map((p) => (
              <article key={p.titulo} className={`${s.perfil} ${p.cor}`}>
                <h3>{p.titulo}</h3>
                <p>{p.texto}</p>
                <div className={s.perfilDestaque}>
                  <strong>{p.destaque}</strong>
                  <span>{p.detalhe}</span>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* 6. Recursos do dia a dia */}
        <section className={s.recursos}>
          <h2 className={s.tituloSecao}>
            Feito para o <em>dia a dia</em> da equipe
          </h2>
          <div className={s.recursosGrade}>
            {RECURSOS.map((r) => (
              <div key={r.titulo} className={s.recurso}>
                <h3>{r.titulo}</h3>
                <p>{r.texto}</p>
              </div>
            ))}
          </div>
        </section>

        {/* 7. Método e referências */}
        <section id="metodo" className={s.metodo}>
          <div className={s.metodoTexto}>
            <h2 className={s.tituloSecao}>
              Construído sobre <em>boas práticas</em>
            </h2>
            <p>
              A política, o processo e as escalas do Carcará seguem referências reconhecidas de segurança da informação e
              gestão de riscos.
            </p>
            <p className={s.nota}>Referências de alinhamento, não certificações do sistema.</p>
          </div>
          <div className={s.referencias}>
            {REFERENCIAS.map((r) => (
              <div key={r.sigla} className={s.referencia}>
                <strong>{r.sigla}</strong>
                <span>{r.texto}</span>
              </div>
            ))}
          </div>
        </section>

        {/* 8. Chamada final */}
        <section className={s.final}>
          <div className={s.finalTexto}>
            <h2>
              Riscos à vista, <em>decisões no prazo</em>
            </h2>
            <div className={s.acoes}>
              <a href={ENTRAR} className={s.botaoUrucum}>Entrar no sistema</a>
              <a href={`${ENTRAR}/guia-de-uso`} className={s.botaoContornoClaro}>Ler o guia de uso</a>
            </div>
          </div>
          <div className={s.finalIcone} aria-hidden="true">
            <IconeCarcara tamanho={260} />
          </div>
        </section>
      </main>

      <footer className={s.rodape}>
        <a href="#inicio" className={s.marca} aria-label="Carcará, voltar ao topo">
          <IconeCarcara tamanho={28} />
          <span>CARCARÁ</span>
        </a>
        <span>Gestão de Riscos de TI · um projeto do lab de Rodrigo Tavares</span>
        <a href="/">lab.rodrigotavares.com.br</a>
      </footer>
    </div>
  );
}

// Matriz 5×5 ilustrativa: cores por nível e alguns riscos posicionados.
function MatrizIlustracao() {
  const cor = (p: number, i: number) => {
    const n = p * i;
    // Mesmos tons da matriz do sistema (MatrizRiscos.module.css).
    if (n >= 15) return "#e7a3a3";
    if (n >= 10) return "#f3c79a";
    if (n >= 5) return "#f6e7b0";
    return "#d7ebdd";
  };
  const qtd: Record<string, number> = { "5-4": 2, "4-4": 3, "4-3": 4, "3-4": 2, "3-3": 5, "2-3": 3, "2-2": 4, "1-2": 2 };
  return (
    <div className={s.matriz}>
      <span className={s.mockRotulo}>Matriz de riscos · residual</span>
      <div className={s.matrizCorpo}>
        <span className={s.matrizEixoY}>Probabilidade</span>
        <div className={s.matrizGrade}>
          {[5, 4, 3, 2, 1].map((p) =>
            [1, 2, 3, 4, 5].map((i) => {
              const n = qtd[`${p}-${i}`];
              return (
                <span key={`${p}-${i}`} style={{ background: cor(p, i) }}>
                  {n ? n : ""}
                </span>
              );
            })
          )}
        </div>
      </div>
      <span className={s.matrizEixoX}>Impacto</span>
    </div>
  );
}
