"use client";

import { useState } from "react";
import Footer from "@/components/Footer";
import FiltrosEscopo, { ESCOPO_VAZIO, qsEscopo, type ValorEscopo } from "@/components/riscos/FiltrosEscopo";

// Ponto de entrada do Relatório Executivo pelo menu: escolhe o escopo (B36:
// unidade com as de baixo, localidade e projeto) e abre a versão de impressão
// (/relatorio?unidade=...&localidade=...&projetoId=...) numa nova aba.

export default function RelatorioExecutivoEntrada() {
  const [escopo, setEscopo] = useState<ValorEscopo>(ESCOPO_VAZIO);
  const qs = qsEscopo(escopo);

  return (
    <>
      <section className="content-block">
        <div className="container">
          <span className="eyebrow">Relatórios</span>
          <h1>Relatório Executivo</h1>
          <p className="lede">
            Resumo executivo do portfólio, de uma unidade organizacional (somando as que estão abaixo dela), de uma localidade ou de um projeto: recomendações priorizadas, matriz, tendências de 12 meses,
            riscos acima do apetite e da tolerância, indicadores (KRIs) em alerta e situação dos planos de ação, pronto
            para imprimir ou salvar como PDF com a data de referência.
          </p>

          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              alignItems: "flex-end",
              gap: "1rem",
              marginTop: "1.5rem",
              padding: "1.25rem",
              background: "var(--surface)",
              border: "1px solid var(--border)",
              borderRadius: "14px",
              maxWidth: "64rem",
            }}
          >
            <FiltrosEscopo valor={escopo} onChange={setEscopo} />
            <a
              href={qs ? `/seguranca/gestao-de-riscos/relatorio?${qs}` : "/seguranca/gestao-de-riscos/relatorio"}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-primary"
              style={{ textDecoration: "none", display: "inline-flex", alignItems: "center", minHeight: "2.75rem" }}
            >
              Emitir relatório
            </a>
          </div>
          <p className="field-helper" style={{ marginTop: "0.75rem" }}>
            O relatório abre numa nova aba. Sem filtros, é o consolidado de todo o portfólio. Com unidade ou localidade, as
            tendências mostram só a posição atual (as fotos mensais são do portfólio e de cada projeto).
          </p>
        </div>
      </section>
      <Footer />
    </>
  );
}
