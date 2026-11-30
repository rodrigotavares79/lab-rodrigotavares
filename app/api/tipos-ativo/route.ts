import { NextRequest, NextResponse } from "next/server";
import { neon } from "@neondatabase/serverless";
import { exigirPermissao } from "@/lib/riscosAuth";
import { sqlAuditado } from "@/lib/sqlAuditado";
import { validarTipoAtivo } from "@/lib/ativosCriticos";

export const dynamic = "force-dynamic";

// B35 · GET: tipos de ativo, com quantos ativos usam cada um. ?ativos=1 só os
// ativos (lista do cadastro de ativos críticos).
export async function GET(request: NextRequest) {
  const guarda = await exigirPermissao("ler");
  if (guarda.resposta) return guarda.resposta;
  try {
    const sql = neon(process.env.DATABASE_URL!, { fetchOptions: { cache: "no-store" } });
    const soAtivos = request.nextUrl.searchParams.get("ativos") === "1";
    const tipos = await sql`
      SELECT t.id, t.nome, t.descricao, t.ativo, t.criado_em,
             (SELECT COUNT(*) FROM sistemas_criticos s WHERE s.tipo = t.nome)::int AS ativos_criticos
      FROM tipos_ativo t
      WHERE ${!soAtivos} OR t.ativo
      ORDER BY t.ativo DESC, t.nome ASC`;
    return NextResponse.json({ tipos, podeGerir: !!guarda.usuario.permissoes.gerirUsuarios });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Erro ao buscar os tipos de ativo." }, { status: 500 });
  }
}

// B35 · POST { nome, descricao? }: cadastra um tipo (Administrador e CISO).
export async function POST(request: NextRequest) {
  const guarda = await exigirPermissao("gerirUsuarios");
  if (guarda.resposta) return guarda.resposta;
  try {
    const d = await request.json().catch(() => ({}));
    const sql = sqlAuditado(guarda.usuario);
    const existentes = (await sql`SELECT id, nome FROM tipos_ativo`) as { id: number; nome: string }[];
    const v = validarTipoAtivo(d ?? {}, existentes);
    if ("erro" in v) return NextResponse.json({ error: v.erro }, { status: 400 });
    const [criado] = await sql`
      INSERT INTO tipos_ativo (nome, descricao, criado_por_email)
      VALUES (${v.nome}, ${v.descricao}, ${guarda.usuario.email})
      RETURNING id, nome`;
    return NextResponse.json({ tipo: criado }, { status: 201 });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Erro ao cadastrar o tipo de ativo." }, { status: 500 });
  }
}
