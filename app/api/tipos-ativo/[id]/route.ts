import { NextRequest, NextResponse } from "next/server";
import { exigirPermissao } from "@/lib/riscosAuth";
import { sqlAuditado } from "@/lib/sqlAuditado";
import { validarTipoAtivo } from "@/lib/ativosCriticos";

export const dynamic = "force-dynamic";

// B35 · PATCH { nome?, descricao?, ativo? }: renomeia, descreve, desativa ou
// reativa um tipo (Administrador e CISO). Renomear atualiza os ativos que usam
// o tipo (chave estrangeira com ON UPDATE CASCADE). Tipo não se exclui: o
// desativado some da lista de ativos novos e continua nos que já o usam.
export async function PATCH(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const guarda = await exigirPermissao("gerirUsuarios");
  if (guarda.resposta) return guarda.resposta;
  const { id } = await props.params;
  try {
    if (!/^\d+$/.test(id ?? "")) return NextResponse.json({ error: "Tipo inválido." }, { status: 400 });
    const d = await request.json().catch(() => ({}));
    const sql = sqlAuditado(guarda.usuario);
    const existentes = (await sql`SELECT id, nome, descricao, ativo FROM tipos_ativo`) as { id: number; nome: string; descricao: string | null; ativo: boolean }[];
    const atual = existentes.find((t) => t.id === Number(id));
    if (!atual) return NextResponse.json({ error: "Tipo não encontrado." }, { status: 404 });

    if (Object.keys(d ?? {}).length === 1 && typeof d.ativo === "boolean") {
      if (!d.ativo && existentes.filter((t) => t.ativo && t.id !== atual.id).length === 0) {
        return NextResponse.json({ error: "Mantenha pelo menos um tipo ativo." }, { status: 409 });
      }
      await sql`UPDATE tipos_ativo SET ativo = ${d.ativo} WHERE id = ${atual.id}`;
      return NextResponse.json({ ativo: d.ativo });
    }

    const v = validarTipoAtivo({ id: atual.id, nome: d.nome ?? atual.nome, descricao: d.descricao !== undefined ? d.descricao : atual.descricao }, existentes);
    if ("erro" in v) return NextResponse.json({ error: v.erro }, { status: 400 });
    await sql`UPDATE tipos_ativo SET nome = ${v.nome}, descricao = ${v.descricao} WHERE id = ${atual.id}`;
    return NextResponse.json({ ok: true, renomeado: v.nome !== atual.nome });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Erro ao salvar o tipo de ativo." }, { status: 500 });
  }
}
