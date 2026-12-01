import { NextRequest, NextResponse } from "next/server";
import { getUsuarioCondominio, podeGerirChamados } from "@/lib/condominioAuth";
import { conectar, getCondominioAtual, resolverUnidade } from "@/lib/condominioDados";
import { cancelamentoSemPenalidade, hojeBrasilia } from "@/lib/condominioReservas";

export const dynamic = "force-dynamic";

// PATCH /api/condominio-reservas/[id]  { acao: "cancelar", motivo?, dispensarTaxa? }
//
// Cancelar não apaga a reserva. Dentro do prazo (até N dias antes) a taxa é
// dispensada; depois dele, a taxa continua a cobrar — o síndico ou um
// conselheiro pode dispensar marcando dispensarTaxa.
// PATCH /api/condominio-reservas/[id]  { acao: "taxa", situacao: "A cobrar" | "Dispensada" }
// — ajuste da cobrança pela administração.
export async function PATCH(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  if (!/^\d+$/.test(id ?? "")) return NextResponse.json({ error: "Reserva inválida." }, { status: 400 });
  try {
    const usuario = await getUsuarioCondominio();
    if (!usuario) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    const gestor = podeGerirChamados(usuario.perfil);

    const body = (await request.json()) ?? {};
    const sql = conectar();
    const condominio = await getCondominioAtual(sql, usuario.condominioId);

    const rows = (await sql`
      SELECT r.id, to_char(r.data, 'YYYY-MM-DD') AS data, r.status, r.unidade_id, r.reservado_por_email,
             r.valor_taxa::float AS valor_taxa, a.cancelamento_dias
      FROM cond_reservas r JOIN cond_areas a ON a.id = r.area_id
      WHERE r.id = ${Number(id)} AND r.condominio_id = ${condominio.id}
    `) as Record<string, any>[];
    if (rows.length === 0) return NextResponse.json({ error: "Reserva não encontrada." }, { status: 404 });
    const reserva = rows[0];

    if (body.acao === "taxa") {
      if (!gestor) return NextResponse.json({ error: "Só o síndico altera a cobrança." }, { status: 403 });
      if (body.situacao !== "A cobrar" && body.situacao !== "Dispensada") {
        return NextResponse.json({ error: "Situação da taxa inválida." }, { status: 400 });
      }
      await sql`UPDATE cond_reservas SET taxa_situacao = ${body.situacao} WHERE id = ${reserva.id}`;
      return NextResponse.json({ ok: true });
    }

    if (body.acao !== "cancelar") return NextResponse.json({ error: "Ação inválida." }, { status: 400 });
    if (reserva.status !== "Confirmada") return NextResponse.json({ error: "Esta reserva já foi cancelada." }, { status: 409 });

    const hoje = hojeBrasilia();
    if (!gestor) {
      const minhaUnidade = await resolverUnidade(sql, condominio.id, usuario);
      const daMinhaUnidade = minhaUnidade?.id === reserva.unidade_id || reserva.reservado_por_email === usuario.email;
      if (!daMinhaUnidade) {
        return NextResponse.json({ error: "Você só pode cancelar reservas da sua unidade." }, { status: 403 });
      }
      if (reserva.data < hoje) {
        return NextResponse.json({ error: "Esta reserva já passou e não pode mais ser cancelada." }, { status: 400 });
      }
    }

    const semPenalidade = cancelamentoSemPenalidade(reserva.data, hoje, Number(reserva.cancelamento_dias));
    const dispensar = semPenalidade || Number(reserva.valor_taxa) === 0 || (gestor && body.dispensarTaxa === true);
    const motivo = typeof body.motivo === "string" && body.motivo.trim() ? body.motivo.trim().slice(0, 500) : null;

    const atualizadas = (await sql`
      UPDATE cond_reservas SET
        status = 'Cancelada',
        taxa_situacao = ${dispensar ? "Dispensada" : "A cobrar"},
        cancelado_em = now(),
        cancelado_por = ${usuario.email},
        motivo_cancelamento = ${motivo}
      WHERE id = ${reserva.id} AND status = 'Confirmada'
      RETURNING id
    `) as Record<string, any>[];
    if (atualizadas.length === 0) return NextResponse.json({ error: "Esta reserva já foi cancelada." }, { status: 409 });

    return NextResponse.json({ ok: true, taxaMantida: !dispensar });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Erro ao cancelar a reserva." }, { status: 500 });
  }
}
