import { NextRequest, NextResponse } from "next/server";
import { conectar } from "@/lib/condominioDados";
import { exigirAdminPlataforma } from "@/lib/condominioPlataforma";
import { validarNome } from "@/lib/condominioRegras";

export const dynamic = "force-dynamic";

// PATCH { nome?, ativo? }: renomeia ou ativa/desativa o condomínio.
// Desativado, ele some para todos os membros; nada é apagado.
export async function PATCH(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  const admin = await exigirAdminPlataforma();
  if (!admin) return NextResponse.json({ error: "Acesso restrito ao administrador da plataforma." }, { status: 403 });
  if (!/^\d+$/.test(id ?? "")) return NextResponse.json({ error: "Condomínio inválido." }, { status: 400 });
  try {
    const body = (await request.json()) ?? {};
    const sql = conectar();
    if (body.nome !== undefined) {
      const erro = validarNome(body.nome, "Nome do condomínio", 80);
      if (erro) return NextResponse.json({ error: erro }, { status: 400 });
    }
    const rows = (await sql`
      UPDATE cond_condominios SET
        nome = COALESCE(${body.nome !== undefined ? String(body.nome).trim() : null}::text, nome),
        ativo = COALESCE(${body.ativo !== undefined ? Boolean(body.ativo) : null}::boolean, ativo),
        atualizado_em = now(), atualizado_por = ${admin.email}
      WHERE id = ${Number(id)} RETURNING id
    `) as unknown[];
    if (rows.length === 0) return NextResponse.json({ error: "Condomínio não encontrado." }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Erro ao alterar o condomínio." }, { status: 500 });
  }
}
