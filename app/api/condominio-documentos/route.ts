import { NextRequest, NextResponse } from "next/server";
import { getUsuarioCondominio, podeGerirChamados, podeVisualizarAdmin } from "@/lib/condominioAuth";
import { conectar } from "@/lib/condominioDados";
import { armazenamentoPrivadoConfigurado, enviarDocumentoPrivado } from "@/lib/condominioAnexos";
import { lerDocumento, validarArquivoDocumento } from "@/lib/condominioDocumentos";
import { hojeBrasilia } from "@/lib/condominioReservas";

export const dynamic = "force-dynamic";

// GET: documentos do condomínio atual que a pessoa pode ver. Condômino vê
// só os ativos "todos os moradores"; a administração (síndico e
// conselheiros) vê também os restritos e os arquivados.
export async function GET() {
  try {
    const usuario = await getUsuarioCondominio();
    if (!usuario) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    const admin = podeVisualizarAdmin(usuario.perfil);
    const sql = conectar();
    const documentos = await sql`
      SELECT id, titulo, categoria, descricao, visibilidade,
             to_char(data_documento, 'YYYY-MM-DD') AS data_documento,
             nome_arquivo, tipo_arquivo, tamanho_bytes, arquivado_em, criado_em, criado_por_nome, atualizado_em
      FROM cond_documentos
      WHERE condominio_id = ${usuario.condominioId}
        AND (${admin}::boolean OR (visibilidade = 'todos' AND arquivado_em IS NULL))
      ORDER BY (arquivado_em IS NOT NULL), categoria, data_documento DESC NULLS LAST, titulo
      LIMIT 500
    `;
    return NextResponse.json({
      documentos,
      podeEditar: podeGerirChamados(usuario.perfil),
      armazenamentoConfigurado: armazenamentoPrivadoConfigurado(),
    });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Erro ao carregar os documentos." }, { status: 500 });
  }
}

// POST (multipart): envia um documento. Só o síndico.
// Campos: arquivo, titulo, categoria, visibilidade, descricao?, dataDocumento?
export async function POST(request: NextRequest) {
  try {
    const usuario = await getUsuarioCondominio();
    if (!usuario) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    if (!podeGerirChamados(usuario.perfil)) {
      return NextResponse.json({ error: "Só o síndico pode enviar documentos." }, { status: 403 });
    }

    const form = await request.formData();
    const campos: Record<string, unknown> = {};
    for (const k of ["titulo", "categoria", "visibilidade", "descricao", "dataDocumento"]) campos[k] = form.get(k);
    const lido = lerDocumento(campos, hojeBrasilia());
    if (!lido.ok) return NextResponse.json({ error: lido.erro }, { status: 400 });

    const arquivo = form.get("arquivo");
    if (!(arquivo instanceof File)) return NextResponse.json({ error: "Selecione o arquivo." }, { status: 400 });
    const valido = validarArquivoDocumento(arquivo.name, arquivo.type, arquivo.size);
    if (!valido.ok) return NextResponse.json({ error: valido.erro }, { status: 400 });

    if (!armazenamentoPrivadoConfigurado()) {
      return NextResponse.json({ error: "O armazenamento privado de arquivos ainda não foi configurado." }, { status: 503 });
    }

    const blob = await enviarDocumentoPrivado(usuario.condominioId, arquivo, arquivo.name, valido.tipo);
    const d = lido.documento;
    const sql = conectar();
    const rows = await sql`
      INSERT INTO cond_documentos (condominio_id, titulo, categoria, descricao, visibilidade, data_documento,
        arquivo_url, nome_arquivo, tipo_arquivo, tamanho_bytes, criado_por_email, criado_por_nome)
      VALUES (${usuario.condominioId}, ${d.titulo}, ${d.categoria}, ${d.descricao}, ${d.visibilidade}, ${d.dataDocumento},
        ${blob.url}, ${arquivo.name.slice(-200)}, ${valido.tipo}, ${arquivo.size}, ${usuario.email}, ${usuario.nome})
      RETURNING id
    `;
    return NextResponse.json({ id: rows[0].id });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Erro ao enviar o documento." }, { status: 500 });
  }
}
