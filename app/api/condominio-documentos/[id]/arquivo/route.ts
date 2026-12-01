import { NextRequest, NextResponse } from "next/server";
import { getUsuarioCondominio, podeVisualizarAdmin } from "@/lib/condominioAuth";
import { conectar } from "@/lib/condominioDados";
import { armazenamentoPrivadoConfigurado, lerAnexoPrivado } from "@/lib/condominioAnexos";
import { cabecalhoDownload, podeVerDocumento } from "@/lib/condominioDocumentos";

export const dynamic = "force-dynamic";

// Entrega o arquivo de um documento. Única porta de acesso: confere o
// condomínio e a visibilidade a cada pedido; o endereço real do arquivo no
// armazenamento nunca chega ao navegador. ?baixar=1 força o download.
export async function GET(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await props.params;
    if (!/^\d+$/.test(id ?? "")) return NextResponse.json({ error: "Documento inválido." }, { status: 400 });
    const usuario = await getUsuarioCondominio();
    if (!usuario) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });

    const sql = conectar();
    const rows = await sql`
      SELECT arquivo_url, nome_arquivo, tipo_arquivo, visibilidade, arquivado_em
      FROM cond_documentos WHERE id = ${id} AND condominio_id = ${usuario.condominioId}
    `;
    const doc = rows[0];
    // Documento de outro condomínio, restrito ou arquivado: para o condômino
    // a resposta é a mesma de "não existe".
    const admin = podeVisualizarAdmin(usuario.perfil);
    if (!doc || !podeVerDocumento(usuario.perfil, doc.visibilidade) || (doc.arquivado_em && !admin)) {
      return NextResponse.json({ error: "Documento não encontrado." }, { status: 404 });
    }
    if (!armazenamentoPrivadoConfigurado()) {
      return NextResponse.json({ error: "Armazenamento privado de arquivos não configurado." }, { status: 503 });
    }

    const resultado = await lerAnexoPrivado(doc.arquivo_url);
    if (!resultado || resultado.statusCode !== 200) {
      return NextResponse.json({ error: "Arquivo do documento não encontrado." }, { status: 404 });
    }
    // Só PDF e imagem abrem no navegador; o resto sempre baixa.
    const abreNoNavegador = doc.tipo_arquivo === "application/pdf" || doc.tipo_arquivo.startsWith("image/");
    const baixar = request.nextUrl.searchParams.get("baixar") === "1" || !abreNoNavegador;
    return new NextResponse(resultado.stream, {
      status: 200,
      headers: {
        "Content-Type": doc.tipo_arquivo,
        "Content-Disposition": cabecalhoDownload(doc.nome_arquivo, baixar),
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Erro ao abrir o documento." }, { status: 500 });
  }
}
