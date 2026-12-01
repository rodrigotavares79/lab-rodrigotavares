import { NextRequest, NextResponse } from "next/server";
import { getUsuarioCondominio, podeGerirChamados, adicionarDiasUteis } from "@/lib/condominioAuth";
import { conectar } from "@/lib/condominioDados";

export const dynamic = "force-dynamic";

// Renova os 30 dias úteis do conselheiro-admin. Quem pode: o síndico, ou o
// próprio conselheiro-admin renovando a si mesmo.
export async function POST(_request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  if (!/^\d+$/.test(id ?? "")) return NextResponse.json({ error: "Usuário inválido." }, { status: 400 });
  try {
    const usuario = await getUsuarioCondominio();
    if (!usuario) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    const podeRenovar = podeGerirChamados(usuario.perfil) || (usuario.id === id && usuario.perfil === "conselheiro_admin");
    if (!podeRenovar) return NextResponse.json({ error: "Você não pode renovar este prazo." }, { status: 403 });

    const novoPrazo = adicionarDiasUteis(new Date(), 30).toISOString();
    const rows = (await conectar()`
      UPDATE cond_membros SET conselheiro_admin_prazo_ate = ${novoPrazo}::timestamptz, conselheiro_admin_avisado = false,
             atualizado_em = now(), atualizado_por = ${usuario.email}
      WHERE id = ${Number(id)} AND condominio_id = ${usuario.condominioId} AND ativo AND perfil = 'conselheiro_admin'
      RETURNING id
    `) as unknown[];
    if (rows.length === 0) return NextResponse.json({ error: "Este usuário não é conselheiro-admin." }, { status: 400 });
    return NextResponse.json({ ok: true, conselheiroAdminPrazoAte: novoPrazo });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Erro ao renovar o prazo." }, { status: 500 });
  }
}
