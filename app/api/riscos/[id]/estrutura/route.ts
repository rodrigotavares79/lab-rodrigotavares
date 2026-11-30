import { NextRequest, NextResponse } from "next/server";
import { exigirPermissao } from "@/lib/riscosAuth";
import { sqlAuditado } from "@/lib/sqlAuditado";
import { conferirEstrutura } from "@/lib/estruturaServidor";
import { ativoCompativel } from "@/lib/estruturaRegras";

export const dynamic = "force-dynamic";

// B32 · PUT { unidadeId, localidadeId, projetoId } — onde o risco está:
// unidade organizacional (obrigatória), localidade e projeto (opcionais).
// Vale em qualquer status, para completar riscos antigos sem unidade. O
// projeto precisa combinar com o projeto do ativo vinculado, se houver.
export async function PUT(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const guarda = await exigirPermissao("editarRiscos");
  if (guarda.resposta) return guarda.resposta;
  const { id } = await props.params;
  try {
    if (!/^\d+$/.test(id ?? "")) return NextResponse.json({ error: "ID de risco inválido." }, { status: 400 });
    const body = await request.json().catch(() => ({}));
    const sql = sqlAuditado(guarda.usuario);
    const [risco] = await sql`
      SELECT r.unidade_id, r.localidade_id, r.projeto_id, s.projeto_id AS ativo_projeto_id
      FROM riscos r LEFT JOIN sistemas_criticos s ON s.id = r.sistema_critico_id
      WHERE r.id = ${id}`;
    if (!risco) return NextResponse.json({ error: "Risco não encontrado." }, { status: 404 });
    const e = await conferirEstrutura(sql, body ?? {}, {
      exigirUnidade: true,
      atuais: { unidadeId: risco.unidade_id, localidadeId: risco.localidade_id, projetoId: risco.projeto_id },
    });
    if ("erro" in e) return NextResponse.json({ error: e.erro }, { status: 400 });
    if (!ativoCompativel(e.projetoId, risco.ativo_projeto_id)) {
      return NextResponse.json({ error: "O ativo vinculado ao risco é de outro projeto. Troque o ativo antes ou mantenha o projeto." }, { status: 409 });
    }
    await sql`
      UPDATE riscos SET unidade_id = ${e.unidadeId}, localidade_id = ${e.localidadeId}, projeto_id = ${e.projetoId}
      WHERE id = ${id}`;
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Erro ao salvar a unidade, a localidade e o projeto do risco." }, { status: 500 });
  }
}
