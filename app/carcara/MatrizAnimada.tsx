"use client";

import { useEffect, useState } from "react";
import s from "./carcara.module.css";

// Matriz 5×5 ilustrativa com um cursor que percorre as células: a célula
// sob o cursor realça a cor do nível e mostra o detalhe. Passando o mouse de
// verdade, o percurso automático pausa e segue o mouse.

type Nivel = "critico" | "alto" | "medio" | "baixo";

function nivel(p: number, i: number): Nivel {
  const n = p * i;
  if (n >= 15) return "critico";
  if (n >= 10) return "alto";
  if (n >= 5) return "medio";
  return "baixo";
}

const ROTULO: Record<Nivel, string> = { critico: "Crítico", alto: "Alto", medio: "Médio", baixo: "Baixo" };

const QTD: Record<string, number> = { "5-4": 2, "4-4": 3, "4-3": 4, "3-4": 2, "3-3": 5, "2-3": 3, "2-2": 4, "1-2": 2 };

// Percurso do cursor (probabilidade-impacto): passa pelas células com riscos,
// subindo do baixo para o crítico.
const PERCURSO = ["1-2", "2-2", "2-3", "3-3", "3-4", "4-3", "4-4", "5-4", "5-5"];

const LINHAS = [5, 4, 3, 2, 1];
const COLUNAS = [1, 2, 3, 4, 5];

export default function MatrizAnimada() {
  const [passo, setPasso] = useState(0);
  const [mouse, setMouse] = useState<string | null>(null);
  const [animar, setAnimar] = useState(true);

  useEffect(() => {
    const reduzir = window.matchMedia("(prefers-reduced-motion: reduce)");
    setAnimar(!reduzir.matches);
  }, []);

  useEffect(() => {
    if (!animar || mouse) return;
    const t = setInterval(() => setPasso((p) => (p + 1) % PERCURSO.length), 1100);
    return () => clearInterval(t);
  }, [animar, mouse]);

  const ativa = mouse ?? (animar ? PERCURSO[passo] : null);
  const [pa, ia] = ativa ? ativa.split("-").map(Number) : [0, 0];
  const linha = LINHAS.indexOf(pa);
  const coluna = ia - 1;

  return (
    <div className={s.matriz}>
      <span className={s.mockRotulo}>Matriz de riscos · residual</span>
      <div className={s.matrizCorpo}>
        <span className={s.matrizEixoY}>Probabilidade</span>
        <div className={s.matrizArea} onMouseLeave={() => setMouse(null)}>
          <div className={`${s.matrizGrade} ${ativa ? s.matrizComFoco : ""}`}>
            {LINHAS.map((p) =>
              COLUNAS.map((i) => {
                const chave = `${p}-${i}`;
                const n = QTD[chave];
                return (
                  <span
                    key={chave}
                    className={`${s.celula} ${s[`celula_${nivel(p, i)}`]} ${chave === ativa ? s.celulaAtiva : ""}`}
                    onMouseEnter={() => setMouse(chave)}
                  >
                    {n ? n : ""}
                  </span>
                );
              })
            )}
          </div>
          {ativa && (
            <>
              <svg
                className={s.cursor}
                style={{ left: `${coluna * 20 + 12}%`, top: `${linha * 20 + 11}%` }}
                width="22"
                height="22"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path d="M4 2 L4 19 L8.5 14.8 L11.6 21.5 L14.6 20.1 L11.6 13.6 L17.8 13.6 Z" fill="#1f1a17" stroke="#fff" strokeWidth="1.6" strokeLinejoin="round" />
              </svg>
              <div
                className={s.dica}
                // Nas colunas da direita a dica se alinha pela direita, para
                // não sair do cartão.
                style={{
                  ...(coluna >= 3 ? { right: `${(4 - coluna) * 20 + 2}%` } : { left: `${coluna * 20 + 4}%` }),
                  top: `${linha * 20 + 20 + (linha >= 3 ? -42 : 0)}%`,
                }}
                role="status"
              >
                <b>
                  {ROTULO[nivel(pa, ia)]} · P{pa} × I{ia} = {pa * ia}
                </b>
                <span>{QTD[ativa] ? `${QTD[ativa]} risco${QTD[ativa] > 1 ? "s" : ""}` : "nenhum risco"}</span>
              </div>
            </>
          )}
        </div>
      </div>
      <span className={s.matrizEixoX}>Impacto</span>
    </div>
  );
}
