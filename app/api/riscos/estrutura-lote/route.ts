import { NextRequest, NextResponse } from "next/server";
import { exigirPermissao } from "@/lib/riscosAuth";
import { sqlAuditado } from "@/lib/sqlAuditado";
import { conferirEstrutura } from "@/lib/estruturaServidor";

export const dynamic = "force-dynamic";

// B32 · POST { ids: number[], unidadeId, localidadeId? } — define a unidade
// organizacional (e, se vier no corpo, a localidade; null = corporativo) de
// vários riscos de uma vez, na lista de riscos. O projeto não muda.
export async function POST(request: NextRequest) {
  const guarda = await exigirPermissao("editarRiscos");
  if (guarda.resposta) return guarda.resposta;
  try {
    const body = await request.json().catch(() => ({}));
    const ids: number[] = Array.isArray(body?.ids) ? [...new Set<number>(body.ids.map(Number).filter((n: number) => Number.isInteger(n) && n > 0))] : [];
    if (ids.length === 0) return NextResponse.json({ error: "Selecione pelo menos um risco." }, { status: 400 });
    if (ids.length > 500) return NextResponse.json({ error: "Até 500 riscos por vez." }, { status: 400 });
    const mudaLocalidade = Object.prototype.hasOwnProperty.call(body, "localidadeId");
    const sql = sqlAuditado(guarda.usuario);
    const e = await conferirEstrutura(sql, { unidadeId: body.unidadeId, localidadeId: mudaLocalidade ? body.localidadeId : null }, { exigirUnidade: true });
    if ("erro" in e) return NextResponse.json({ error: e.erro }, { status: 400 });
    const linhas = mudaLocalidade
      ? await sql`UPDATE riscos SET unidade_id = ${e.unidadeId}, localidade_id = ${e.localidadeId} WHERE id = ANY(${ids}) RETURNING id`
      : await sql`UPDATE riscos SET unidade_id = ${e.unidadeId} WHERE id = ANY(${ids}) RETURNING id`;
    return NextResponse.json({ atualizados: linhas.length });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Erro ao atualizar os riscos." }, { status: 500 });
  }
}
