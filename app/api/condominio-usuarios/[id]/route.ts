import { NextRequest, NextResponse } from "next/server";
import { getUsuarioCondominio, podeGerirChamados, ehPerfil, adicionarDiasUteis } from "@/lib/condominioAuth";
import { conectar, validarUnidadeInformada } from "@/lib/condominioDados";
import { ehViolacaoUnica } from "@/lib/condominioMembros";

export const dynamic = "force-dynamic";

// Edita o perfil/unidade de uma pessoa no condomínio, ou a remove
// ({ remover: true }) — remover desativa só o vínculo com este condomínio;
// a conta no Lab e os outros condomínios dela continuam.
export async function PATCH(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  if (!/^\d+$/.test(id ?? "")) return NextResponse.json({ error: "Usuário inválido." }, { status: 400 });
  try {
    const usuario = await getUsuarioCondominio();
    if (!usuario || !podeGerirChamados(usuario.perfil)) {
      return NextResponse.json({ error: "Só o síndico altera o perfil de um condômino." }, { status: 403 });
    }
    const body = (await request.json()) ?? {};
    const sql = conectar();
    const alvoRows = (await sql`
      SELECT id, perfil FROM cond_membros WHERE id = ${Number(id)} AND condominio_id = ${usuario.condominioId} AND ativo
    `) as Record<string, any>[];
    if (alvoRows.length === 0) return NextResponse.json({ error: "Pessoa não encontrada neste condomínio." }, { status: 404 });
    const alvo = alvoRows[0];

    if (body.remover === true) {
      if (String(alvo.id) === usuario.id) return NextResponse.json({ error: "Você não pode remover a si mesmo." }, { status: 400 });
      if (alvo.perfil === "sindico") return NextResponse.json({ error: "O síndico não pode ser removido; use a troca de síndico." }, { status: 400 });
      await sql`UPDATE cond_membros SET ativo = false, atualizado_em = now(), atualizado_por = ${usuario.email} WHERE id = ${alvo.id}`;
      return NextResponse.json({ ok: true });
    }

    const { perfil, unidadeId } = body;
    if (!ehPerfil(perfil)) return NextResponse.json({ error: "Perfil inválido." }, { status: 400 });
    if (String(alvo.id) === usuario.id && perfil !== "sindico") {
      return NextResponse.json({ error: "Para deixar de ser síndico, use a troca de síndico." }, { status: 400 });
    }
    const unidade = await validarUnidadeInformada(sql, usuario.condominioId, unidadeId);
    if (!unidade.ok) return NextResponse.json({ error: unidade.erro }, { status: 400 });

    // Eleição de conselheiro-admin abre prazo novo; sair do papel limpa o prazo.
    const virouConsAdmin = perfil === "conselheiro_admin" && alvo.perfil !== "conselheiro_admin";
    const saiuConsAdmin = perfil !== "conselheiro_admin" && alvo.perfil === "conselheiro_admin";
    const prazo = virouConsAdmin ? adicionarDiasUteis(new Date(), 30).toISOString() : null;
    try {
      await sql`
        UPDATE cond_membros SET
          perfil = ${perfil}, unidade_id = ${unidade.unidade?.id ?? null},
          conselheiro_admin_prazo_ate = CASE WHEN ${virouConsAdmin}::boolean THEN ${prazo}::timestamptz
                                             WHEN ${saiuConsAdmin}::boolean THEN NULL ELSE conselheiro_admin_prazo_ate END,
          conselheiro_admin_avisado = CASE WHEN ${virouConsAdmin || saiuConsAdmin}::boolean THEN false ELSE conselheiro_admin_avisado END,
          atualizado_em = now(), atualizado_por = ${usuario.email}
        WHERE id = ${alvo.id}
      `;
    } catch (err) {
      if (ehViolacaoUnica(err, "uq_cond_membros_sindico")) {
        return NextResponse.json({ error: "Já existe um síndico neste condomínio. Para trocar, use a ação \"Cadastrar Síndico\" do conselheiro-admin." }, { status: 409 });
      }
      if (ehViolacaoUnica(err, "uq_cond_membros_cons_admin")) {
        return NextResponse.json({ error: "Já existe um conselheiro-admin ativo. Renove o prazo dele em vez de eleger outro." }, { status: 409 });
      }
      throw err;
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Erro ao atualizar o usuário." }, { status: 500 });
  }
}
