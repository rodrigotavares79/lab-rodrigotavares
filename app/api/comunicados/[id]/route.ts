import { NextRequest, NextResponse } from "next/server";
import { getUsuarioCondominio, podeGerirChamados } from "@/lib/condominioAuth";
import { conectar, getCondominioAtual } from "@/lib/condominioDados";
import { lerAviso } from "@/lib/condominioAvisos";
import { hojeBrasilia } from "@/lib/condominioReservas";

export const dynamic = "force-dynamic";

// PATCH /api/comunicados/[id]
//   { acao: "editar", titulo, corpo, categoria, assinatura, fixado, exibirAte }
//   { acao: "fixar" | "desafixar" | "arquivar" | "reativar" }
// Avisos não são apagados: arquivar tira do Início e mantém no histórico.
export async function PATCH(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  if (!/^\d+$/.test(id ?? "")) return NextResponse.json({ error: "Aviso inválido." }, { status: 400 });
  try {
    const usuario = await getUsuarioCondominio();
    if (!usuario || !podeGerirChamados(usuario.perfil)) {
      return NextResponse.json({ error: "Só o síndico ou um conselheiro altera avisos." }, { status: 403 });
    }
    const body = (await request.json()) ?? {};
    const sql = conectar();
    const condominio = await getCondominioAtual(sql);
    const avisoId = Number(id);

    const existe = (await sql`
      SELECT id FROM comunicados WHERE id = ${avisoId} AND (condominio_id = ${condominio.id} OR condominio_id IS NULL)
    `) as Record<string, any>[];
    if (existe.length === 0) return NextResponse.json({ error: "Aviso não encontrado." }, { status: 404 });

    switch (body.acao) {
      case "editar": {
        const entrada = lerAviso(body, hojeBrasilia());
        if (!entrada.ok) return NextResponse.json({ error: entrada.erro }, { status: 400 });
        const a = entrada.aviso;
        await sql.transaction([
          sql`UPDATE comunicados SET fixado = false WHERE ${a.fixado}::boolean AND fixado AND id <> ${avisoId} AND condominio_id = ${condominio.id}`,
          sql`
            UPDATE comunicados SET titulo = ${a.titulo}, corpo = ${a.corpo}, categoria = ${a.categoria}, autor_nome = ${a.assinatura},
              fixado = ${a.fixado}, exibir_ate = ${a.exibirAte}::date, atualizado_em = now(), atualizado_por = ${usuario.email}
            WHERE id = ${avisoId}
          `,
        ]);
        break;
      }
      case "fixar":
        await sql.transaction([
          sql`UPDATE comunicados SET fixado = false WHERE fixado AND id <> ${avisoId} AND condominio_id = ${condominio.id}`,
          sql`UPDATE comunicados SET fixado = true, arquivado_em = NULL, atualizado_em = now(), atualizado_por = ${usuario.email} WHERE id = ${avisoId}`,
        ]);
        break;
      case "desafixar":
        await sql`UPDATE comunicados SET fixado = false, atualizado_em = now(), atualizado_por = ${usuario.email} WHERE id = ${avisoId}`;
        break;
      case "arquivar":
        await sql`UPDATE comunicados SET arquivado_em = now(), fixado = false, atualizado_em = now(), atualizado_por = ${usuario.email} WHERE id = ${avisoId}`;
        break;
      case "reativar":
        await sql`UPDATE comunicados SET arquivado_em = NULL, atualizado_em = now(), atualizado_por = ${usuario.email} WHERE id = ${avisoId}`;
        break;
      default:
        return NextResponse.json({ error: "Ação inválida." }, { status: 400 });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Erro ao alterar o aviso." }, { status: 500 });
  }
}
