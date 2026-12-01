import { NextRequest, NextResponse } from "next/server";
import { getUsuarioCondominio, podeGerirChamados } from "@/lib/condominioAuth";
import { conectar, getCondominioAtual } from "@/lib/condominioDados";
import { lerEntradaArea } from "@/lib/condominioAreasEntrada";

export const dynamic = "force-dynamic";

// Edita uma área comum. Mudanças de regra (antecedência, limite, taxa,
// cancelamento) valem para reservas feitas daqui em diante; as já feitas
// mantêm a taxa calculada na hora da reserva.
export async function PATCH(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  if (!/^\d+$/.test(id ?? "")) return NextResponse.json({ error: "Área inválida." }, { status: 400 });
  try {
    const usuario = await getUsuarioCondominio();
    if (!usuario || !podeGerirChamados(usuario.perfil)) {
      return NextResponse.json({ error: "Só o síndico altera as áreas comuns." }, { status: 403 });
    }
    const entrada = lerEntradaArea((await request.json()) ?? {});
    if (!entrada.ok) return NextResponse.json({ error: entrada.erro }, { status: 400 });
    const a = entrada.area;
    const sql = conectar();
    const condominio = await getCondominioAtual(sql, usuario.condominioId);
    let rows: Record<string, any>[];
    try {
      rows = (await sql`
        UPDATE cond_areas SET
          nome = ${a.nome}, regulamento = ${a.regulamento}, permite_periodos = ${a.permitePeriodos},
          permite_preparo = ${a.permitePreparo}, antecedencia_min_dias = ${a.antecedenciaMinDias},
          antecedencia_max_dias = ${a.antecedenciaMaxDias}, limite_mes_unidade = ${a.limiteMesUnidade},
          taxa_percentual = ${a.taxaPercentual}, cancelamento_dias = ${a.cancelamentoDias}, ativo = ${a.ativo},
          atualizado_em = now(), atualizado_por = ${usuario.email}
        WHERE id = ${Number(id)} AND condominio_id = ${condominio.id}
        RETURNING id
      `) as Record<string, any>[];
    } catch (err) {
      if ((err as { code?: string })?.code === "23505") {
        return NextResponse.json({ error: "Já existe uma área com esse nome." }, { status: 409 });
      }
      throw err;
    }
    if (rows.length === 0) return NextResponse.json({ error: "Área não encontrada." }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Erro ao salvar a área." }, { status: 500 });
  }
}
