import { NextRequest, NextResponse } from "next/server";
import { exigirPermissao } from "@/lib/riscosAuth";
import { sqlAuditado } from "@/lib/sqlAuditado";
import { validarAtivo } from "@/lib/ativosCriticos";
import { conferirEstrutura } from "@/lib/estruturaServidor";

export const dynamic = "force-dynamic";

// B14 · PATCH: edita um ativo/processo do inventário ou muda a situação
// ({ ativo: false } inativa; some das escolhas no cadastro de riscos, mas os
// riscos já vinculados continuam apontando para ele).
export async function PATCH(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const guarda = await exigirPermissao("editarRiscos");
  if (guarda.resposta) return guarda.resposta;
  const { id } = await props.params;
  try {
    if (!/^\d+$/.test(id ?? "")) return NextResponse.json({ error: "Ativo inválido." }, { status: 400 });
    const body = await request.json().catch(() => ({}));
    const sql = sqlAuditado(guarda.usuario);
    const [atual] = await sql`SELECT id, projeto_id, unidade_id, localidade_id, nome, ativo FROM sistemas_criticos WHERE id = ${id}`;
    if (!atual) return NextResponse.json({ error: "Ativo não encontrado." }, { status: 404 });

    if (Object.keys(body ?? {}).length === 1 && typeof body.ativo === "boolean") {
      await sql`UPDATE sistemas_criticos SET ativo = ${body.ativo} WHERE id = ${id}`;
      return NextResponse.json({ ativo: body.ativo });
    }

    // B35: tipo ativo em Tipos de ativo, ou o tipo que o item já tem (mesmo desativado).
    const tipos = ((await sql`SELECT nome FROM tipos_ativo WHERE ativo OR nome = (SELECT tipo FROM sistemas_criticos WHERE id = ${id})`) as { nome: string }[]).map((t) => t.nome);
    const v = validarAtivo(body ?? {}, tipos);
    if ("erro" in v) return NextResponse.json({ error: v.erro }, { status: 400 });
    const a = v.ativo;
    // B32: unidade e localidade editáveis (unidade obrigatória ao salvar); o
    // projeto não muda depois do cadastro, só pode ser definido se estava vazio.
    const e = await conferirEstrutura(
      sql,
      { unidadeId: body.unidadeId, localidadeId: body.localidadeId, projetoId: atual.projeto_id ?? body.projetoId },
      { exigirUnidade: true, atuais: { unidadeId: atual.unidade_id, localidadeId: atual.localidade_id, projetoId: atual.projeto_id } },
    );
    if ("erro" in e) return NextResponse.json({ error: e.erro }, { status: 400 });
    // Nome repetido só é checado quando o nome muda: o inventário herdado tem
    // cópias com o mesmo nome, que precisam continuar editáveis.
    const nomeMudou = String(atual.nome).toLowerCase() !== a.nome.toLowerCase();
    const [duplicado] = nomeMudou
      ? await sql`
          SELECT id FROM sistemas_criticos
          WHERE projeto_id = ${e.projetoId} AND lower(nome) = lower(${a.nome}) AND ativo AND id <> ${id}
        `
      : [];
    if (duplicado) {
      return NextResponse.json({ error: "Já existe um item ativo com esse nome neste projeto." }, { status: 409 });
    }
    await sql`
      UPDATE sistemas_criticos
      SET projeto_id = ${e.projetoId}, unidade_id = ${e.unidadeId}, localidade_id = ${e.localidadeId},
          nome = ${a.nome}, tipo = ${a.tipo}, descricao = ${a.descricao},
          custo_indisponibilidade_hora = ${a.custoIndisponibilidadeHora},
          custo_restauracao_hora_homem = ${a.custoRestauracaoHoraHomem}
      WHERE id = ${id}
    `;
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Erro ao salvar o ativo." }, { status: 500 });
  }
}
