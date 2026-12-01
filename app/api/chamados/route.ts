import { NextRequest, NextResponse } from "next/server";
import { getUsuarioCondominio, podeVisualizarAdmin } from "@/lib/condominioAuth";
import { mascararAutorDoChamado } from "@/lib/condominioPrivacidade";
import { calcularPrazo, ehUrgenciaValida, validarNome } from "@/lib/condominioRegras";
import { conectar, getCondominioAtual, resolverUnidade, temVariasTorres } from "@/lib/condominioDados";

export const dynamic = "force-dynamic";

// Síndico/Conselheiro/Conselheiro-Admin veem todos os chamados do condomínio (os dois
// primeiros podem resolver; o conselheiro-admin só visualiza). Condômino vê
// só os que ele mesmo abriu, mais os marcados como "Global (visível a
// todos)" — mesma regra do app original no Bubble.
export async function GET() {
  try {
    const usuario = await getUsuarioCondominio();
    if (!usuario) {
      return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    }

    const sql = conectar();
    const condominio = await getCondominioAtual(sql, usuario.condominioId);
    const gerente = podeVisualizarAdmin(usuario.perfil);

    const rows = (gerente
      ? await sql`
          SELECT c.id, c.titulo, c.status, c.urgencia, c.prazo_sla, c.global, c.area_comum,
                 (c.aberto_por_email = ${usuario.email}) AS meu,
                 c.aberto_por_nome, c.aberto_por_unidade, c.criado_em, c.descricao,
                 cat.nome AS categoria, t.nome AS torre, f.nome_fantasia AS fornecedor
          FROM chamados c
          LEFT JOIN cond_categorias cat ON cat.id = c.categoria_id
          LEFT JOIN cond_unidades u ON u.id = c.unidade_id
          LEFT JOIN cond_torres t ON t.id = u.torre_id
          LEFT JOIN fornecedores f ON f.id = c.fornecedor_id
          WHERE c.condominio_id = ${condominio.id}
          ORDER BY c.criado_em DESC
        `
      : await sql`
          SELECT c.id, c.titulo, c.status, c.urgencia, c.prazo_sla, c.global, c.area_comum,
                 (c.aberto_por_email = ${usuario.email}) AS meu,
                 c.aberto_por_nome, c.aberto_por_unidade, c.aberto_por_email, c.criado_em, c.descricao,
                 cat.nome AS categoria, t.nome AS torre, f.nome_fantasia AS fornecedor
          FROM chamados c
          LEFT JOIN cond_categorias cat ON cat.id = c.categoria_id
          LEFT JOIN cond_unidades u ON u.id = c.unidade_id
          LEFT JOIN cond_torres t ON t.id = u.torre_id
          LEFT JOIN fornecedores f ON f.id = c.fornecedor_id
          WHERE c.condominio_id = ${condominio.id}
            AND (c.aberto_por_email = ${usuario.email} OR c.global = true)
          ORDER BY c.criado_em DESC
        `) as Record<string, any>[];

    // Condômino: nos chamados globais abertos por outra pessoa, o autor
    // aparece só como "Morador" (sem nome nem unidade).
    // A torre só vai para a tela de quem pode ver a unidade de quem abriu.
    const chamados = gerente
      ? rows
      : rows.map((c) => {
          const { aberto_por_email, ...resto } = c;
          return aberto_por_email === usuario.email ? resto : { ...mascararAutorDoChamado(resto), torre: null };
        });

    const variasTorres = gerente ? await temVariasTorres(sql, condominio.id) : false;

    return NextResponse.json({ chamados, perfil: usuario.perfil, variasTorres });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Erro ao buscar chamados." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const usuario = await getUsuarioCondominio();
    if (!usuario) {
      return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    }

    const { titulo, descricao, categoriaId, urgencia, areaComum } = (await request.json()) ?? {};
    const erroTitulo = validarNome(titulo, "Título", 120);
    if (erroTitulo) {
      return NextResponse.json({ error: erroTitulo }, { status: 400 });
    }
    if (!ehUrgenciaValida(urgencia)) {
      return NextResponse.json({ error: "Informe se o chamado é Urgente ou Normal." }, { status: 400 });
    }
    if (!Number.isInteger(Number(categoriaId))) {
      return NextResponse.json({ error: "Escolha a categoria." }, { status: 400 });
    }

    const sql = conectar();
    const condominio = await getCondominioAtual(sql, usuario.condominioId);

    const categoriaRows = (await sql`
      SELECT id FROM cond_categorias
      WHERE id = ${Number(categoriaId)} AND condominio_id = ${condominio.id} AND ativo
    `) as Record<string, any>[];
    if (categoriaRows.length === 0) {
      return NextResponse.json({ error: "Categoria não encontrada ou desativada. Escolha outra." }, { status: 400 });
    }

    // Local: a unidade de quem abre ou uma área comum do condomínio.
    const emAreaComum = areaComum === true;
    const unidade = emAreaComum ? null : await resolverUnidade(sql, condominio.id, usuario);
    if (!emAreaComum && !unidade) {
      return NextResponse.json(
        { error: "Sua unidade não está cadastrada no sistema. Marque \"Área comum\" ou peça ao síndico para vincular sua unidade." },
        { status: 400 }
      );
    }

    const prazo = calcularPrazo(new Date(), urgencia, condominio).toISOString();

    // Abertura e primeira linha do histórico numa única instrução SQL: ou
    // as duas gravações acontecem, ou nenhuma — o chamado nunca fica sem o
    // registro de abertura na linha do tempo.
    const rows = (await sql`
      WITH novo AS (
        INSERT INTO chamados (
          condominio_id, titulo, descricao, categoria_id, urgencia, status, prazo_sla,
          unidade_id, area_comum, aberto_por_email, aberto_por_nome, aberto_por_unidade
        ) VALUES (
          ${condominio.id}, ${String(titulo).trim()}, ${descricao || null}, ${Number(categoriaId)}, ${urgencia}, 'Aberto',
          ${prazo}::timestamptz, ${unidade?.id ?? null}, ${emAreaComum},
          ${usuario.email}, ${usuario.nome}, ${unidade?.rotulo ?? usuario.unidade}
        )
        RETURNING id
      )
      INSERT INTO chamados_historico (chamado_id, status_anterior, status_novo, autor_email, autor_nome)
      SELECT id, NULL, 'Aberto', ${usuario.email}, ${usuario.nome} FROM novo
      RETURNING chamado_id AS id
    `) as Record<string, any>[];

    const chamadoId = rows[0].id;

    return NextResponse.json({ ok: true, id: chamadoId });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Erro ao abrir o chamado." }, { status: 500 });
  }
}
