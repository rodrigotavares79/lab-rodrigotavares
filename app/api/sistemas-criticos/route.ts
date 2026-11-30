import { exigirPermissao } from "@/lib/riscosAuth";
import { NextRequest, NextResponse } from "next/server";
import { neon } from "@neondatabase/serverless";

// Ativos para o campo "Ativo ou processo" do cadastro de risco.
// Com ?projetoId: os do projeto e os sem projeto. Sem ele (B32: risco sem
// projeto): todos os ativos ativos.
export async function GET(request: NextRequest) {
  const guarda = await exigirPermissao("ler");
  if (guarda.resposta) return guarda.resposta;
  try {
    const projetoId = request.nextUrl.searchParams.get("projetoId");
    const pid = projetoId && /^\d+$/.test(projetoId) ? Number(projetoId) : null;
    const sql = neon(process.env.DATABASE_URL!, { fetchOptions: { cache: "no-store" } });
    const rows = await sql`
      SELECT s.id, s.nome, s.tipo,
             (SELECT COALESCE(sigla, nome) FROM unidades_organizacionais WHERE id = s.unidade_id) AS unidade, s.custo_indisponibilidade_hora, s.custo_restauracao_hora_homem,
             s.projeto_id, p.nome AS projeto
      FROM sistemas_criticos s
      LEFT JOIN projetos p ON p.id = s.projeto_id
      WHERE s.ativo AND (${pid}::int IS NULL OR s.projeto_id = ${pid} OR s.projeto_id IS NULL)
      ORDER BY s.nome ASC
    `;
    return NextResponse.json({ sistemas: rows });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Erro ao buscar sistemas críticos." }, { status: 500 });
  }
}
