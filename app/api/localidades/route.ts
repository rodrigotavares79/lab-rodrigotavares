import { NextRequest, NextResponse } from "next/server";
import { neon } from "@neondatabase/serverless";
import { exigirPermissao } from "@/lib/riscosAuth";
import { sqlAuditado } from "@/lib/sqlAuditado";
import { criarLocalidade } from "@/lib/estruturaServidor";

export const dynamic = "force-dynamic";

// B30 · GET: localidades, com o uso de cada uma. ?ativas=1 só as ativas.
export async function GET(request: NextRequest) {
  const guarda = await exigirPermissao("ler");
  if (guarda.resposta) return guarda.resposta;
  try {
    const sql = neon(process.env.DATABASE_URL!, { fetchOptions: { cache: "no-store" } });
    const soAtivas = request.nextUrl.searchParams.get("ativas") === "1";
    const localidades = await sql`
      SELECT l.id, l.nome, l.tipo, l.cidade, l.uf, l.ativo,
             (SELECT COUNT(*) FROM riscos r WHERE r.localidade_id = l.id)::int AS riscos,
             (SELECT COUNT(*) FROM sistemas_criticos s WHERE s.localidade_id = l.id)::int AS ativos_criticos,
             (SELECT COUNT(*) FROM assessments a WHERE a.localidade_id = l.id)::int AS assessments
      FROM localidades l
      WHERE ${!soAtivas} OR l.ativo
      ORDER BY l.ativo DESC, l.nome
    `;
    return NextResponse.json({ localidades, podeGerir: guarda.usuario.permissoes.gerirUsuarios });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Erro ao buscar as localidades." }, { status: 500 });
  }
}

// B30 · POST: cadastra uma localidade (Administrador e CISO). Corpo: { nome, tipo, cidade?, uf? }.
export async function POST(request: NextRequest) {
  const guarda = await exigirPermissao("gerirUsuarios");
  if (guarda.resposta) return guarda.resposta;
  try {
    const d = await request.json().catch(() => ({}));
    const r = await criarLocalidade(sqlAuditado(guarda.usuario), d ?? {}, guarda.usuario.email);
    if ("erro" in r) return NextResponse.json({ error: r.erro }, { status: 400 });
    return NextResponse.json({ localidade: r }, { status: 201 });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Erro ao cadastrar a localidade." }, { status: 500 });
  }
}
