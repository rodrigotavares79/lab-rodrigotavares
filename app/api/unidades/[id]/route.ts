import { NextRequest, NextResponse } from "next/server";
import { exigirPermissao } from "@/lib/riscosAuth";
import { sqlAuditado } from "@/lib/sqlAuditado";
import { normalizarNome, podeDesativarUnidade, validarUnidade } from "@/lib/estruturaRegras";
import { listarUnidades } from "@/lib/estruturaServidor";

export const dynamic = "force-dynamic";

// B30 · PATCH: altera nome, sigla, responsável, posição na estrutura (mesmo
// nível, outra mãe) ou desativa/reativa (Administrador e CISO). Unidade não
// se exclui; só se desativa sem unidades ativas abaixo.
export async function PATCH(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const guarda = await exigirPermissao("gerirUsuarios");
  if (guarda.resposta) return guarda.resposta;
  const { id } = await props.params;
  if (!/^\d+$/.test(id ?? "")) return NextResponse.json({ error: "Unidade inválida." }, { status: 400 });
  try {
    const d = await request.json().catch(() => ({}));
    const sql = sqlAuditado(guarda.usuario);
    const [atual] = await sql`SELECT * FROM unidades_organizacionais WHERE id = ${Number(id)}`;
    if (!atual) return NextResponse.json({ error: "Unidade não encontrada." }, { status: 404 });
    const unidades = await listarUnidades(sql);

    const nome = d.nome !== undefined ? normalizarNome(d.nome) : atual.nome;
    const paiId = d.paiId !== undefined ? (d.paiId === null || d.paiId === "" ? null : Number(d.paiId)) : atual.pai_id;
    const erro = validarUnidade({ id: atual.id, nome, nivel: atual.nivel, paiId }, unidades);
    if (erro) return NextResponse.json({ error: erro }, { status: 400 });

    const ativo = typeof d.ativo === "boolean" ? d.ativo : atual.ativo;
    if (atual.ativo && !ativo) {
      const bloqueio = podeDesativarUnidade(atual.id, unidades);
      if (bloqueio) return NextResponse.json({ error: bloqueio }, { status: 409 });
    }
    if (!atual.ativo && ativo && paiId) {
      const pai = unidades.find((u) => u.id === paiId);
      if (pai && !pai.ativo) return NextResponse.json({ error: `Reative antes "${pai.nome}".` }, { status: 409 });
    }
    const txt = (v: unknown, atualV: string | null, max: number) => (v === undefined ? atualV : typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);
    await sql`
      UPDATE unidades_organizacionais SET nome = ${nome}, sigla = ${txt(d.sigla, atual.sigla, 20)}, pai_id = ${paiId},
        responsavel_nome = ${txt(d.responsavelNome, atual.responsavel_nome, 120)},
        responsavel_email = ${txt(d.responsavelEmail, atual.responsavel_email, 200)}, ativo = ${ativo}
      WHERE id = ${atual.id}
    `;
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Erro ao alterar a unidade." }, { status: 500 });
  }
}
