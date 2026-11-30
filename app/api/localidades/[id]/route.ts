import { NextRequest, NextResponse } from "next/server";
import { exigirPermissao } from "@/lib/riscosAuth";
import { sqlAuditado } from "@/lib/sqlAuditado";
import { chaveNome, normalizarNome, validarLocalidade } from "@/lib/estruturaRegras";

export const dynamic = "force-dynamic";

// B30 · PATCH: altera ou desativa/reativa uma localidade (Administrador e CISO).
export async function PATCH(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const guarda = await exigirPermissao("gerirUsuarios");
  if (guarda.resposta) return guarda.resposta;
  const { id } = await props.params;
  if (!/^\d+$/.test(id ?? "")) return NextResponse.json({ error: "Localidade inválida." }, { status: 400 });
  try {
    const d = await request.json().catch(() => ({}));
    const sql = sqlAuditado(guarda.usuario);
    const [atual] = await sql`SELECT * FROM localidades WHERE id = ${Number(id)}`;
    if (!atual) return NextResponse.json({ error: "Localidade não encontrada." }, { status: 404 });
    const novo = {
      nome: d.nome !== undefined ? normalizarNome(d.nome) : atual.nome,
      tipo: d.tipo ?? atual.tipo,
      cidade: d.cidade !== undefined ? d.cidade : atual.cidade,
      uf: d.uf !== undefined ? d.uf : atual.uf,
    };
    const erro = validarLocalidade(novo);
    if (erro) return NextResponse.json({ error: erro }, { status: 400 });
    const outras = (await sql`SELECT id, nome FROM localidades WHERE id <> ${atual.id}`) as { id: number; nome: string }[];
    const igual = outras.find((l) => chaveNome(l.nome) === chaveNome(novo.nome));
    if (igual) return NextResponse.json({ error: `Já existe a localidade "${igual.nome}".` }, { status: 409 });
    const ativo = typeof d.ativo === "boolean" ? d.ativo : atual.ativo;
    const cidade = typeof novo.cidade === "string" && novo.cidade.trim() ? novo.cidade.trim().slice(0, 80) : null;
    const uf = novo.uf ? String(novo.uf).toUpperCase() : null;
    await sql`UPDATE localidades SET nome = ${novo.nome}, tipo = ${novo.tipo}, cidade = ${cidade}, uf = ${uf}, ativo = ${ativo} WHERE id = ${atual.id}`;
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Erro ao alterar a localidade." }, { status: 500 });
  }
}
