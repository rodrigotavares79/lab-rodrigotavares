import { NextRequest, NextResponse } from "next/server";
import { neon } from "@neondatabase/serverless";
import { exigirPermissao } from "@/lib/riscosAuth";
import { sqlAuditado } from "@/lib/sqlAuditado";
import { CADASTROS_SOLICITAVEIS, chaveNome, normalizarNome, validarSolicitacaoCadastro } from "@/lib/estruturaRegras";
import { listarUnidades } from "@/lib/estruturaServidor";

export const dynamic = "force-dynamic";

// B29/B30 · GET ?cadastro=projeto|unidade|localidade: pedidos de inclusão.
// Quem administra vê todos; os demais, só os próprios.
export async function GET(request: NextRequest) {
  const guarda = await exigirPermissao("ler");
  if (guarda.resposta) return guarda.resposta;
  try {
    const sql = neon(process.env.DATABASE_URL!, { fetchOptions: { cache: "no-store" } });
    const u = guarda.usuario;
    const c = request.nextUrl.searchParams.get("cadastro");
    const cadastro = CADASTROS_SOLICITAVEIS.includes(c as any) ? c : null;
    const todas = u.permissoes.gerirUsuarios;
    const solicitacoes = await sql`
      SELECT s.*, p.nome AS projeto_nome, un.nome AS unidade_nome, l.nome AS localidade_nome, pai.nome AS pai_nome
      FROM solicitacoes_cadastro s
      LEFT JOIN projetos p ON p.id = s.projeto_id
      LEFT JOIN unidades_organizacionais un ON un.id = s.unidade_id
      LEFT JOIN localidades l ON l.id = s.localidade_id
      LEFT JOIN unidades_organizacionais pai ON pai.id = s.pai_id
      WHERE (${cadastro}::text IS NULL OR s.cadastro = ${cadastro})
        AND (${todas} OR lower(s.solicitado_por_email) = lower(${u.email}))
      ORDER BY (s.situacao = 'Pendente') DESC, s.solicitado_em DESC
      LIMIT 100
    `;
    return NextResponse.json({ solicitacoes, podeDecidir: todas, email: u.email });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Erro ao buscar as solicitações." }, { status: 500 });
  }
}

// B29/B30 · POST: pede a inclusão de um projeto, unidade ou localidade que
// não está na lista (editarRiscos). Corpo: { cadastro, nome, justificativa,
// nivel?, paiId?, tipoLocalidade?, cidade?, uf? }.
export async function POST(request: NextRequest) {
  const guarda = await exigirPermissao("editarRiscos");
  if (guarda.resposta) return guarda.resposta;
  try {
    const d = (await request.json().catch(() => ({}))) ?? {};
    const sql = sqlAuditado(guarda.usuario);
    const unidades = await listarUnidades(sql);
    const erro = validarSolicitacaoCadastro(d, unidades);
    if (erro) return NextResponse.json({ error: erro }, { status: 400 });
    const nome = normalizarNome(d.nome);
    const chave = chaveNome(nome);

    // Já existe?
    const existentes =
      d.cadastro === "projeto"
        ? await sql`SELECT nome, ativo FROM projetos`
        : d.cadastro === "localidade"
          ? await sql`SELECT nome, ativo FROM localidades`
          : unidades.filter((x) => (x.pai_id ?? null) === (d.paiId ? Number(d.paiId) : null));
    const igual = (existentes as { nome: string; ativo: boolean }[]).find((x) => chaveNome(x.nome) === chave);
    if (igual) {
      return NextResponse.json(
        { error: igual.ativo ? `"${igual.nome}" já está na lista.` : `"${igual.nome}" existe, mas está inativo. Peça a reativação a um Administrador ou CISO.` },
        { status: 409 }
      );
    }
    const pendentes = (await sql`SELECT nome FROM solicitacoes_cadastro WHERE situacao = 'Pendente' AND cadastro = ${d.cadastro}`) as { nome: string }[];
    if (pendentes.some((x) => chaveNome(x.nome) === chave)) return NextResponse.json({ error: `Já há um pedido pendente para "${nome}".` }, { status: 409 });

    const unidade = d.cadastro === "unidade";
    const local = d.cadastro === "localidade";
    const [s] = await sql`
      INSERT INTO solicitacoes_cadastro (cadastro, nome, justificativa, nivel, pai_id, tipo_localidade, cidade, uf, solicitado_por_email, solicitado_por_nome)
      VALUES (${d.cadastro}, ${nome}, ${String(d.justificativa).trim().slice(0, 1000)},
              ${unidade ? d.nivel : null}, ${unidade && d.paiId ? Number(d.paiId) : null},
              ${local && d.tipoLocalidade ? d.tipoLocalidade : null},
              ${local && typeof d.cidade === "string" && d.cidade.trim() ? d.cidade.trim().slice(0, 80) : null},
              ${local && d.uf ? String(d.uf).toUpperCase() : null},
              ${guarda.usuario.email}, ${guarda.usuario.nome})
      RETURNING id
    `;
    return NextResponse.json({ solicitacao: s }, { status: 201 });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Erro ao registrar a solicitação." }, { status: 500 });
  }
}
