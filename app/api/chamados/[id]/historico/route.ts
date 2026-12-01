import { NextRequest, NextResponse } from "next/server";
import { neon } from "@neondatabase/serverless";
import { getUsuarioCondominio, podeVisualizarAdmin } from "@/lib/condominioAuth";
import { emVisaoRestrita, emailsDaAdministracao, nomeVisivel } from "@/lib/condominioPrivacidade";

export const dynamic = "force-dynamic";

// Linha do tempo completa do chamado — quem vê o chamado vê o histórico
// inteiro dele (não tem distinção de nota interna aqui, diferente de
// mensagens).
export async function GET(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  try {
    const usuario = await getUsuarioCondominio();
    if (!usuario) {
      return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    }

    const { id } = params;
    if (!id || !/^\d+$/.test(id)) {
      return NextResponse.json({ error: "ID de chamado inválido." }, { status: 400 });
    }

    const sql = neon(process.env.DATABASE_URL!, { fetchOptions: { cache: "no-store" } });

    const chamadoRows = await sql`SELECT aberto_por_email, global FROM chamados WHERE id = ${id} AND condominio_id = ${usuario.condominioId}`;
    if (chamadoRows.length === 0) {
      return NextResponse.json({ error: "Chamado não encontrado." }, { status: 404 });
    }
    const chamado = chamadoRows[0];
    const podeVer = podeVisualizarAdmin(usuario.perfil) || chamado.global || chamado.aberto_por_email === usuario.email;
    if (!podeVer) {
      return NextResponse.json({ error: "Você não tem acesso a este chamado." }, { status: 403 });
    }

    const historico = await sql`
      SELECT h.id, h.status_anterior, h.status_novo, h.justificativa, h.global,
             h.autor_email, h.autor_nome, h.criado_em, f.nome_fantasia AS fornecedor
      FROM chamados_historico h
      LEFT JOIN fornecedores f ON f.id = h.fornecedor_id
      WHERE h.chamado_id = ${id}
      ORDER BY h.criado_em DESC
    `;

    // Em chamado global de outra pessoa, quem movimentou aparece pelo nome
    // só se for da administração; a abertura (feita pelo morador) vira
    // "Morador". O e-mail do autor nunca sai da API.
    const restrita = emVisaoRestrita(usuario, chamado);
    const administracao = restrita ? await emailsDaAdministracao(usuario.condominioId, historico.map((h) => h.autor_email)) : new Set<string>();
    const linhas = historico.map(({ autor_email, ...h }) => ({
      ...h,
      autor_nome: restrita ? nomeVisivel(autor_email, h.autor_nome, usuario, administracao) : h.autor_nome,
    }));

    return NextResponse.json({ historico: linhas });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Erro ao buscar o histórico." }, { status: 500 });
  }
}
