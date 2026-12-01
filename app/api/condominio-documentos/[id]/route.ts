import { NextRequest, NextResponse } from "next/server";
import { getUsuarioCondominio, podeGerirChamados } from "@/lib/condominioAuth";
import { conectar } from "@/lib/condominioDados";
import { lerDocumento } from "@/lib/condominioDocumentos";
import { hojeBrasilia } from "@/lib/condominioReservas";

export const dynamic = "force-dynamic";

// PATCH: { acao: "editar", titulo, categoria, visibilidade, descricao?, dataDocumento? }
//      | { acao: "arquivar" } | { acao: "reativar" }. Só o síndico.
// Arquivar tira o documento da lista dos moradores; o arquivo é mantido.
// Para trocar o arquivo, envie um documento novo e arquive o antigo.
export async function PATCH(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await props.params;
    if (!/^\d+$/.test(id ?? "")) return NextResponse.json({ error: "Documento inválido." }, { status: 400 });
    const usuario = await getUsuarioCondominio();
    if (!usuario) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    if (!podeGerirChamados(usuario.perfil)) {
      return NextResponse.json({ error: "Só o síndico pode alterar documentos." }, { status: 403 });
    }

    const corpo = await request.json().catch(() => ({}));
    const sql = conectar();
    let rows;
    if (corpo.acao === "editar") {
      const lido = lerDocumento(corpo, hojeBrasilia());
      if (!lido.ok) return NextResponse.json({ error: lido.erro }, { status: 400 });
      const d = lido.documento;
      rows = await sql`
        UPDATE cond_documentos SET titulo = ${d.titulo}, categoria = ${d.categoria}, descricao = ${d.descricao},
          visibilidade = ${d.visibilidade}, data_documento = ${d.dataDocumento},
          atualizado_em = now(), atualizado_por = ${usuario.email}
        WHERE id = ${id} AND condominio_id = ${usuario.condominioId}
        RETURNING id
      `;
    } else if (corpo.acao === "arquivar" || corpo.acao === "reativar") {
      const arquivar = corpo.acao === "arquivar";
      rows = await sql`
        UPDATE cond_documentos SET arquivado_em = CASE WHEN ${arquivar}::boolean THEN now() ELSE NULL END,
          atualizado_em = now(), atualizado_por = ${usuario.email}
        WHERE id = ${id} AND condominio_id = ${usuario.condominioId}
        RETURNING id
      `;
    } else {
      return NextResponse.json({ error: "Ação inválida." }, { status: 400 });
    }
    if (rows.length === 0) return NextResponse.json({ error: "Documento não encontrado." }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Erro ao alterar o documento." }, { status: 500 });
  }
}
