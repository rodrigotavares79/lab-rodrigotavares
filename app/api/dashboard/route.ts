import { exigirPermissao } from "@/lib/riscosAuth";
import { NextRequest, NextResponse } from "next/server";
import { neon } from "@neondatabase/serverless";
import { obterIndicadores } from "@/lib/indicadoresRiscos";
import { situacaoDoRisco } from "@/lib/apetiteRisco";
import { limitesVigentes } from "@/lib/apetiteServidor";
import { listarKris } from "@/lib/kriServidor";
import { situacaoMedicao } from "@/lib/kriRisco";
import { altosOuCriticos, conformidadeTratamento, mesesAte, serie, type FotoIndicadores } from "@/lib/fotosIndicadores";
import { hojeSaoPaulo } from "@/lib/revisaoRisco";
import { cobertura } from "@/lib/mapeamentoControles";
import { acoesPorPrazo, apetitePorCategoria, funilTratamento } from "@/lib/cockpitRisco";
import { chaveFoto, escopoTemFotos, lerEscopo, raizPadrao, unidadeDoConsolidado } from "@/lib/escopoRiscos";
import { idsDoEscopo } from "@/lib/escopoServidor";

export const dynamic = "force-dynamic";

// Dashboard (cockpit). Os indicadores de base vêm de lib/indicadoresRiscos
// (fonte única, mesmas definições do Início e do Relatório Executivo); o
// resto junta apetite (B18), KRIs (B21), fotos mensais (B22), exposição (B23)
// e cobertura de frameworks (B24) para a leitura gerencial numa tela só.
// B36: escopo opcional (?projetoId=, ?unidade= com as de baixo ou "sem",
// ?localidade= ou "corp"); sem ele, todo o portfólio.
export async function GET(request: NextRequest) {
  const guarda = await exigirPermissao("ler");
  if (guarda.resposta) return guarda.resposta;
  try {
    const lido = lerEscopo(request.nextUrl.searchParams);
    if ("erro" in lido) return NextResponse.json({ error: lido.erro }, { status: 400 });
    const escopo = lido.escopo;
    const p = escopo.projetoId;
    const sql = neon(process.env.DATABASE_URL!, { fetchOptions: { cache: "no-store" } });
    const ids = await idsDoEscopo(sql as any, escopo);
    const comFotos = escopoTemFotos(escopo);
    const hoje = hojeSaoPaulo();
    const meses = mesesAte(hoje.slice(0, 7) + "-01", 6);

    const [ind, vig, riscos, prazosAcoes, [aceit], [apetitePend], [semDono], todosKris, fotos, unidades, controlesConf] = await Promise.all([
      obterIndicadores(sql, escopo),
      limitesVigentes(sql),
      // Todos os riscos do escopo com o resumo dos planos: base do apetite
      // (só ativos), do funil do tratamento, da exposição e do consolidado.
      sql`
        SELECT r.id, r.projeto_id, COALESCE(pr.nome, 'Sem projeto') AS projeto, r.unidade_id, r.categoria, r.gatilho, r.titulo,
               r.impacto_qualitativo, r.status, r.exposicao_ale,
               COUNT(pa.id)::int AS planos,
               COUNT(pa.id) FILTER (WHERE pa.status IS DISTINCT FROM 'Concluído')::int AS planos_abertos,
               COUNT(pa.id) FILTER (WHERE pa.status = 'Concluído' AND pa.auditoria_status = 'Conforme')::int AS planos_conformes
        FROM riscos r
        LEFT JOIN projetos pr ON pr.id = r.projeto_id
        LEFT JOIN planos_acao pa ON pa.risco_id = r.id
        WHERE (${ids}::int[] IS NULL OR r.id = ANY(${ids}::int[]))
        GROUP BY r.id, pr.nome
      `,
      // Ações abertas de riscos ativos (mesmo universo de "ação atrasada").
      sql`
        SELECT to_char(NULLIF(a.prazo::text, '')::date, 'YYYY-MM-DD') AS prazo
        FROM acoes a
        JOIN planos_acao pa ON pa.id = a.plano_acao_id
        JOIN riscos r ON r.id = pa.risco_id
        WHERE a.status IS DISTINCT FROM 'Concluído' AND r.status <> 'Mitigado'
          AND (${ids}::int[] IS NULL OR r.id = ANY(${ids}::int[]))
      `,
      sql`
        SELECT
          COUNT(*) FILTER (WHERE a.situacao = 'Pendente')::int AS pendentes,
          COUNT(*) FILTER (
            WHERE a.situacao = 'Aprovada' AND r.status = 'Aceito'
              AND a.valido_ate >= (now() AT TIME ZONE 'America/Sao_Paulo')::date
          )::int AS vigentes,
          COUNT(*) FILTER (
            WHERE a.situacao = 'Aprovada' AND r.status = 'Aceito'
              AND a.valido_ate >= (now() AT TIME ZONE 'America/Sao_Paulo')::date
              AND a.valido_ate <= (now() AT TIME ZONE 'America/Sao_Paulo')::date + 60
          )::int AS vencendo
        FROM aceitacoes_risco a JOIN riscos r ON r.id = a.risco_id
        WHERE (${ids}::int[] IS NULL OR r.id = ANY(${ids}::int[]))
      `,
      sql`SELECT versao FROM apetite_versoes WHERE situacao = 'Pendente'`,
      sql`SELECT COUNT(*)::int AS n FROM riscos WHERE dono_email IS NULL AND status <> 'Mitigado' AND (${ids}::int[] IS NULL OR id = ANY(${ids}::int[]))`,
      listarKris(sql),
      // Fotos mensais (B22/B36): do portfólio, de um projeto ou de uma unidade;
      // com localidade (ou filtros combinados) a tendência mostra só o mês corrente.
      comFotos
        ? sql`
            SELECT to_char(referencia, 'YYYY-MM-DD') AS referencia, dados
            FROM fotos_indicadores
            WHERE COALESCE(projeto_id, 0) = ${chaveFoto(escopo).projetoId} AND COALESCE(unidade_id, 0) = ${chaveFoto(escopo).unidadeId}
              AND referencia >= ${meses[0]}
            ORDER BY referencia
          `
        : Promise.resolve([]),
      sql`SELECT id, nome, sigla, nivel, pai_id FROM unidades_organizacionais`,
      sql`
        SELECT rc.framework, rc.controle_id, rc.status
        FROM riscos_controles rc JOIN riscos r ON r.id = rc.risco_id
        WHERE rc.situacao = 'confirmado' AND r.status <> 'Mitigado'
          AND (${ids}::int[] IS NULL OR r.id = ANY(${ids}::int[]))
      `,
    ]);

    const todos = riscos as any[];
    const ativos = todos
      .filter((r) => r.status !== "Mitigado")
      .map((r) => ({ ...r, situacao: situacaoDoRisco(r, vig.mapa), ale: r.exposicao_ale === null ? null : Number(r.exposicao_ale) }));
    const acimaTolerancia = ativos.filter((r) => r.situacao === "acima_tolerancia").length;
    const acimaApetite = ativos.filter((r) => r.situacao === "acima_apetite").length;
    const comEstimativa = ativos.filter((r) => r.ale !== null);
    const perdaAnual = comEstimativa.reduce((t, r) => t + r.ale, 0);

    // KRIs ativos do escopo, piores primeiro.
    const ORDEM_FAIXA: Record<string, number> = { vermelho: 0, amarelo: 1, verde: 2 };
    const kris = (todosKris as any[])
      // B36: com unidade ou localidade, os KRIs ligados a riscos do escopo.
      .filter((k) => k.ativo && (comFotos ? p === null || k.projeto_id === p : ids !== null && ids.includes(k.risco_id)))
      .map((k) => ({
        id: k.id, codigo: k.codigo, nome: k.nome, unidade: k.unidade, risco_id: k.risco_id,
        ultimo_valor: k.ultimo_valor, ultima_referencia: k.ultima_referencia, ultima_faixa: k.ultima_faixa,
        historico: k.historico, medicao: situacaoMedicao(k.ultima_referencia, k.frequencia, hoje),
      }))
      .sort((a, b) => (ORDEM_FAIXA[a.ultima_faixa] ?? 3) - (ORDEM_FAIXA[b.ultima_faixa] ?? 3) || String(a.codigo).localeCompare(String(b.codigo)));

    // Tendência dos KPIs: fotos mensais (B22). O mês corrente usa o valor ao
    // vivo; a variação compara com a foto do mês anterior.
    const f = fotos as { referencia: string; dados: FotoIndicadores }[];
    const k = ind.kpis;
    const conformidadeHoje = k.altoCriticoTotal ? Math.round((k.altoCriticoComTratamento / k.altoCriticoTotal) * 100) : null;
    const comHoje = (s: (number | null)[], hojeValor: number | null) => [...s.slice(0, -1), hojeValor];
    const tendencia = {
      meses,
      ativos: comHoje(serie(meses, f, (d) => d.ativos), k.ativos),
      criticosAltos: comHoje(serie(meses, f, (d) => altosOuCriticos(d.ativosPorNivel)), k.criticos + k.altos),
      conformidade: comHoje(serie(meses, f, (d) => conformidadeTratamento(d) as number), conformidadeHoje),
      acoesAtrasadas: comHoje(serie(meses, f, (d) => d.acoesAtrasadas), k.acoesAtrasadas),
    };

    // B36: consolidado por unidade, na unidade logo abaixo da raiz (unidade
    // filtrada ou, sem filtro, a Presidência).
    const us = unidades as { id: number; nome: string; sigla: string | null; nivel: string; pai_id: number | null }[];
    const raiz = typeof escopo.unidade === "number" ? escopo.unidade : raizPadrao(us);
    const porUnidade = new Map<string, { unidade: string; unidade_id: number | null; total: number; ativos: number; criticos: number; acimaTolerancia: number; perdaAnual: number }>();
    const linhaUnidade = (r: any) => {
      const uid = unidadeDoConsolidado(r.unidade_id, us, raiz);
      const u = us.find((x) => x.id === uid);
      const chave = String(uid);
      const nome = u ? (uid === raiz && raiz !== null && r.unidade_id === raiz ? `${u.nome} (direto)` : u.nome) : "Sem unidade definida";
      const l = porUnidade.get(chave) ?? { unidade: nome, unidade_id: uid, total: 0, ativos: 0, criticos: 0, acimaTolerancia: 0, perdaAnual: 0 };
      porUnidade.set(chave, l);
      return l;
    };
    for (const r of todos) linhaUnidade(r).total++;
    for (const r of ativos) {
      const l = linhaUnidade(r);
      l.ativos++;
      if (r.impacto_qualitativo === "Crítico") l.criticos++;
      if (r.situacao === "acima_tolerancia") l.acimaTolerancia++;
      if (r.ale !== null) l.perdaAnual += r.ale;
    }

    // Consolidado por projeto.
    const porProjeto = new Map<string, { projeto: string; projeto_id: number; total: number; ativos: number; criticos: number; acimaTolerancia: number; perdaAnual: number }>();
    for (const r of todos) {
      const l = porProjeto.get(r.projeto) ?? { projeto: r.projeto, projeto_id: r.projeto_id, total: 0, ativos: 0, criticos: 0, acimaTolerancia: 0, perdaAnual: 0 };
      l.total++;
      porProjeto.set(r.projeto, l);
    }
    for (const r of ativos) {
      const l = porProjeto.get(r.projeto)!;
      l.ativos++;
      if (r.impacto_qualitativo === "Crítico") l.criticos++;
      if (r.situacao === "acima_tolerancia") l.acimaTolerancia++;
      if (r.ale !== null) l.perdaAnual += r.ale;
    }

    return NextResponse.json({
      dataReferencia: hoje,
      kpis: {
        total: k.total,
        ativos: k.ativos,
        mitigados: k.mitigados,
        criticos: k.criticos,
        altos: k.altos,
        criticosAltos: k.criticos + k.altos,
        acimaTolerancia,
        acimaApetite,
        perdaAnual,
        comEstimativa: comEstimativa.length,
        conformidade: conformidadeHoje,
        altoCriticoTotal: k.altoCriticoTotal,
        acoesAtrasadas: k.acoesAtrasadas,
      },
      tendencia,
      matriz: ind.matriz,
      apetite: { versao: vig.versao, porCategoria: apetitePorCategoria(ativos) },
      funil: funilTratamento(
        todos.map((r) => ({ status: r.status, planos: r.planos, planosAbertos: r.planos_abertos, planosConformes: r.planos_conformes }))
      ),
      acoesPrazo: acoesPorPrazo((prazosAcoes as any[]).map((a) => a.prazo), hoje),
      aceitacoes: aceit,
      mitigacao: ind.inerenteXAtual,
      niveisIniciais: ind.niveisIniciais,
      niveisAtuaisTodos: ind.niveisAtuaisTodos,
      kris,
      exposicao: {
        total: perdaAnual,
        comEstimativa: comEstimativa.length,
        ativos: ativos.length,
        top: [...comEstimativa]
          .sort((a, b) => b.ale - a.ale)
          .slice(0, 5)
          .map((r) => ({ id: r.id, titulo: r.titulo, gatilho: r.gatilho, impacto_qualitativo: r.impacto_qualitativo, ale: r.ale })),
      },
      coberturaFrameworks: cobertura(controlesConf as any[]),
      pendencias: {
        semTratamento: k.semTratamento,
        revisoesVencidas: k.revisoesVencidas,
        auditoriaPendentes: k.auditoriaPendentes,
        aceitacoesPendentes: aceit.pendentes,
        apetitePendente: apetitePend?.versao ?? null,
        semDono: semDono.n,
        krisSemMedicao: kris.filter((x) => x.medicao !== "em_dia").length,
      },
      consolidado: [...porProjeto.values()].sort((a, b) => b.acimaTolerancia - a.acimaTolerancia || b.criticos - a.criticos || b.ativos - a.ativos),
      consolidadoUnidades: [...porUnidade.values()].sort((a, b) => b.acimaTolerancia - a.acimaTolerancia || b.criticos - a.criticos || b.ativos - a.ativos),
      tendenciaHistorica: comFotos,
    });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Erro ao buscar dados do dashboard." }, { status: 500 });
  }
}
