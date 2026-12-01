import { NextRequest, NextResponse } from "next/server";
import { neon } from "@neondatabase/serverless";
import { getUsuarioCondominio, podeGerirChamados, podeVisualizarAdmin } from "@/lib/condominioAuth";

export const dynamic = "force-dynamic";

// Lista de fornecedores (CNPJ, contato, e-mail, telefone) é informação
// administrativa — condômino comum não tem acesso.
export async function GET() {
  try {
    const usuario = await getUsuarioCondominio();
    if (!usuario || !podeVisualizarAdmin(usuario.perfil)) {
      return NextResponse.json({ error: "Só síndico, conselheiro ou conselheiro-admin vê os fornecedores." }, { status: 403 });
    }

    const sql = neon(process.env.DATABASE_URL!, { fetchOptions: { cache: "no-store" } });
    const rows = await sql`
      SELECT id, nome_fantasia, cnpj, categoria_servico, nome_contato, email, telefone, ativo, criado_em
      FROM fornecedores WHERE condominio_id = ${usuario.condominioId}
      ORDER BY ativo DESC, nome_fantasia ASC
    `;
    return NextResponse.json({ fornecedores: rows, podeEditar: podeGerirChamados(usuario.perfil) });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Erro ao buscar fornecedores." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const usuario = await getUsuarioCondominio();
    if (!usuario || !podeGerirChamados(usuario.perfil)) {
      return NextResponse.json({ error: "Só o síndico cadastra fornecedor." }, { status: 403 });
    }

    const { nomeFantasia, cnpj, categoriaServico, nomeContato, email, telefone } = await request.json();
    if (!nomeFantasia || typeof nomeFantasia !== "string") {
      return NextResponse.json({ error: "Nome fantasia é obrigatório." }, { status: 400 });
    }

    const sql = neon(process.env.DATABASE_URL!, { fetchOptions: { cache: "no-store" } });
    const rows = await sql`
      INSERT INTO fornecedores (condominio_id, nome_fantasia, cnpj, categoria_servico, nome_contato, email, telefone, cadastrado_por)
      VALUES (${usuario.condominioId}, ${nomeFantasia}, ${cnpj || null}, ${categoriaServico || null}, ${nomeContato || null}, ${email || null}, ${telefone || null}, ${usuario.email})
      RETURNING id, nome_fantasia, cnpj, categoria_servico, nome_contato, email, telefone, ativo, criado_em
    `;
    return NextResponse.json({ fornecedor: rows[0] });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Erro ao cadastrar fornecedor." }, { status: 500 });
  }
}
