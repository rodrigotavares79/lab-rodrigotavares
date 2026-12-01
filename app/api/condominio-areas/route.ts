import { NextRequest, NextResponse } from "next/server";
import { getUsuarioCondominio, podeGerirChamados, podeVisualizarAdmin } from "@/lib/condominioAuth";
import { conectar, getCondominioAtual } from "@/lib/condominioDados";
import { lerEntradaArea } from "@/lib/condominioAreasEntrada";
import { getSalarioMinimo, listarAreas } from "@/lib/condominioReservasDados";

export const dynamic = "force-dynamic";

// Áreas comuns reserváveis (Configurações).
// GET: administração vê todas, com o salário mínimo usado na taxa.
// POST: o síndico cadastra uma área nova.
export async function GET() {
  try {
    const usuario = await getUsuarioCondominio();
    if (!usuario || !podeVisualizarAdmin(usuario.perfil)) {
      return NextResponse.json({ error: "Acesso restrito à administração." }, { status: 403 });
    }
    const sql = conectar();
    const condominio = await getCondominioAtual(sql, usuario.condominioId);
    const [areas, salarioMinimo] = await Promise.all([
      listarAreas(sql, condominio.id, true),
      getSalarioMinimo(sql, condominio.id),
    ]);
    return NextResponse.json({ areas, salarioMinimo, podeEditar: podeGerirChamados(usuario.perfil) });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Erro ao carregar as áreas comuns." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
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
    try {
      const rows = (await sql`
        INSERT INTO cond_areas (
          condominio_id, nome, regulamento, permite_periodos, permite_preparo, antecedencia_min_dias,
          antecedencia_max_dias, limite_mes_unidade, taxa_percentual, cancelamento_dias, ativo, ordem, atualizado_por
        ) VALUES (
          ${condominio.id}, ${a.nome}, ${a.regulamento}, ${a.permitePeriodos}, ${a.permitePreparo}, ${a.antecedenciaMinDias},
          ${a.antecedenciaMaxDias}, ${a.limiteMesUnidade}, ${a.taxaPercentual}, ${a.cancelamentoDias}, ${a.ativo},
          (SELECT COALESCE(max(ordem), 0) + 1 FROM cond_areas WHERE condominio_id = ${condominio.id}), ${usuario.email}
        )
        RETURNING id
      `) as Record<string, any>[];
      return NextResponse.json({ ok: true, id: rows[0].id });
    } catch (err) {
      if ((err as { code?: string })?.code === "23505") {
        return NextResponse.json({ error: "Já existe uma área com esse nome." }, { status: 409 });
      }
      throw err;
    }
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Erro ao cadastrar a área." }, { status: 500 });
  }
}
