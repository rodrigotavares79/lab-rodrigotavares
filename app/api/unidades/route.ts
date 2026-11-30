import { NextRequest, NextResponse } from "next/server";
import { neon } from "@neondatabase/serverless";
import { exigirPermissao } from "@/lib/riscosAuth";
import { sqlAuditado } from "@/lib/sqlAuditado";
import { criarUnidade } from "@/lib/estruturaServidor";

export const dynamic = "force-dynamic";

// B30 · GET: unidades organizacionais (B33: níveis do organograma, ver lib/estruturaRegras.ts), com o
// uso de cada uma. ?ativas=1 só as ativas (listas de cadastro).
export async function GET(request: NextRequest) {
  const guarda = await exigirPermissao("ler");
  if (guarda.resposta) return guarda.resposta;
  try {
    const sql = neon(process.env.DATABASE_URL!, { fetchOptions: { cache: "no-store" } });
    const soAtivas = request.nextUrl.searchParams.get("ativas") === "1";
    const unidades = await sql`
      SELECT u.id, u.nome, u.sigla, u.nivel, u.pai_id, u.ativo, u.responsavel_nome, u.responsavel_email,
             (SELECT COUNT(*) FROM riscos r WHERE r.unidade_id = u.id)::int AS riscos,
             (SELECT COUNT(*) FROM sistemas_criticos s WHERE s.unidade_id = u.id)::int AS ativos_criticos,
             (SELECT COUNT(*) FROM assessments a WHERE a.unidade_id = u.id)::int AS assessments
      FROM unidades_organizacionais u
      WHERE ${!soAtivas} OR u.ativo
      ORDER BY u.nome
    `;
    return NextResponse.json({ unidades, podeGerir: guarda.usuario.permissoes.gerirUsuarios });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Erro ao buscar as unidades." }, { status: 500 });
  }
}

// B30 · POST: cadastra uma unidade (Administrador e CISO). Corpo:
// { nome, sigla?, nivel, paiId?, responsavelNome?, responsavelEmail? }.
export async function POST(request: NextRequest) {
  const guarda = await exigirPermissao("gerirUsuarios");
  if (guarda.resposta) return guarda.resposta;
  try {
    const d = await request.json().catch(() => ({}));
    const r = await criarUnidade(sqlAuditado(guarda.usuario), d ?? {}, guarda.usuario.email);
    if ("erro" in r) return NextResponse.json({ error: r.erro }, { status: 400 });
    return NextResponse.json({ unidade: r }, { status: 201 });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Erro ao cadastrar a unidade." }, { status: 500 });
  }
}
