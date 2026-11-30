import { NextRequest, NextResponse } from "next/server";
import { neon } from "@neondatabase/serverless";
import { exigirPermissao } from "@/lib/riscosAuth";
import { sqlAuditado } from "@/lib/sqlAuditado";
import { validarAtivo } from "@/lib/ativosCriticos";
import { conferirEstrutura } from "@/lib/estruturaServidor";

export const dynamic = "force-dynamic";

// B14 · Inventário de ativos e processos críticos (tabela sistemas_criticos).
// GET ?projetoId=&inativos=1 · lista (com unidade e localidade, B32) com a contagem de riscos vinculados.
export async function GET(request: NextRequest) {
  const guarda = await exigirPermissao("ler");
  if (guarda.resposta) return guarda.resposta;
  try {
    const projetoParam = request.nextUrl.searchParams.get("projetoId");
    const projetoId = projetoParam && /^\d+$/.test(projetoParam) ? Number(projetoParam) : null;
    const incluirInativos = request.nextUrl.searchParams.get("inativos") === "1";
    const sql = neon(process.env.DATABASE_URL!, { fetchOptions: { cache: "no-store" } });
    const ativos = await sql`
      SELECT s.id, s.projeto_id, p.nome AS projeto, s.unidade_id, uo.nome AS unidade, uo.sigla AS unidade_sigla,
             s.localidade_id, lo.nome AS localidade, s.nome, s.tipo, s.descricao, s.ativo,
             s.custo_indisponibilidade_hora, s.custo_restauracao_hora_homem, s.criado_em,
             (SELECT COUNT(*) FROM riscos r WHERE r.sistema_critico_id = s.id)::int AS riscos
      FROM sistemas_criticos s
      LEFT JOIN projetos p ON p.id = s.projeto_id
      LEFT JOIN unidades_organizacionais uo ON uo.id = s.unidade_id
      LEFT JOIN localidades lo ON lo.id = s.localidade_id
      WHERE (${projetoId}::int IS NULL OR s.projeto_id = ${projetoId})
        AND (${incluirInativos} OR s.ativo)
      ORDER BY s.nome, s.id
    `;
    return NextResponse.json({ ativos, podeEditar: !!guarda.usuario.permissoes.editarRiscos });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Erro ao buscar o inventário." }, { status: 500 });
  }
}

// POST · cadastra um ativo ou processo (quem edita riscos).
export async function POST(request: NextRequest) {
  const guarda = await exigirPermissao("editarRiscos");
  if (guarda.resposta) return guarda.resposta;
  try {
    const body = await request.json().catch(() => ({}));
    const sql = sqlAuditado(guarda.usuario);
    // B35: tipo precisa estar cadastrado e ativo em Tipos de ativo.
    const tipos = ((await sql`SELECT nome FROM tipos_ativo WHERE ativo ORDER BY nome`) as { nome: string }[]).map((t) => t.nome);
    const v = validarAtivo(body ?? {}, tipos);
    if ("erro" in v) return NextResponse.json({ error: v.erro }, { status: 400 });
    const a = v.ativo;
    // B32: unidade organizacional obrigatória; localidade e projeto opcionais.
    const e = await conferirEstrutura(sql, body ?? {}, { exigirUnidade: true });
    if ("erro" in e) return NextResponse.json({ error: e.erro }, { status: 400 });
    const projetoId = e.projetoId;
    // Nome único entre os ativos do mesmo projeto ou, sem projeto, da mesma unidade.
    const [duplicado] = await sql`
      SELECT id FROM sistemas_criticos
      WHERE lower(nome) = lower(${a.nome}) AND ativo
        AND (CASE WHEN ${projetoId}::int IS NULL THEN projeto_id IS NULL AND unidade_id = ${e.unidadeId} ELSE projeto_id = ${projetoId} END)
    `;
    if (duplicado) {
      return NextResponse.json({ error: projetoId ? "Já existe um item ativo com esse nome neste projeto." : "Já existe um item ativo com esse nome nesta unidade." }, { status: 409 });
    }
    const [novo] = await sql`
      INSERT INTO sistemas_criticos
        (projeto_id, unidade_id, localidade_id, nome, tipo, descricao, custo_indisponibilidade_hora, custo_restauracao_hora_homem)
      VALUES (${projetoId}, ${e.unidadeId}, ${e.localidadeId}, ${a.nome}, ${a.tipo}, ${a.descricao},
              ${a.custoIndisponibilidadeHora}, ${a.custoRestauracaoHoraHomem})
      RETURNING id
    `;
    return NextResponse.json({ id: novo.id }, { status: 201 });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Erro ao cadastrar o ativo." }, { status: 500 });
  }
}
