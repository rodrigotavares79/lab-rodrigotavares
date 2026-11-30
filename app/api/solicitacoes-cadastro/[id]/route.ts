import { NextRequest, NextResponse } from "next/server";
import { exigirPermissao } from "@/lib/riscosAuth";
import { sqlAuditado } from "@/lib/sqlAuditado";
import { normalizarNomeProjeto, projetoComMesmoNome, validarDecisao } from "@/lib/projetosRegras";
import { criarLocalidade, criarUnidade } from "@/lib/estruturaServidor";

export const dynamic = "force-dynamic";

// B29/B30 · POST: decide um pedido de inclusão (Administrador e CISO).
// Recusar: { decisao: "Recusada", motivo }.
// Aprovar criando: { decisao: "Aprovada", nome, ...campos do cadastro (nivel,
// paiId, sigla / tipo, cidade, uf) } — quem decide pode ajustar o pedido.
// Aprovar apontando um registro que já existe: { decisao: "Aprovada", existenteId }.
export async function POST(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const guarda = await exigirPermissao("gerirUsuarios");
  if (guarda.resposta) return guarda.resposta;
  const { id } = await props.params;
  if (!/^\d+$/.test(id ?? "")) return NextResponse.json({ error: "Solicitação inválida." }, { status: 400 });
  try {
    const d = (await request.json().catch(() => ({}))) ?? {};
    const u = guarda.usuario;
    const sql = sqlAuditado(u);
    const [s] = await sql`SELECT * FROM solicitacoes_cadastro WHERE id = ${Number(id)}`;
    if (!s) return NextResponse.json({ error: "Solicitação não encontrada." }, { status: 404 });
    const erro = validarDecisao({ ...d, projetoExistenteId: d.existenteId }, { situacao: s.situacao, solicitante: s.solicitado_por_email, decisor: u.email });
    if (erro) return NextResponse.json({ error: erro }, { status: 409 });

    if (d.decisao === "Recusada") {
      await sql`
        UPDATE solicitacoes_cadastro SET situacao = 'Recusada', motivo_recusa = ${String(d.motivo).trim().slice(0, 1000)},
          decidido_por_email = ${u.email}, decidido_por_nome = ${u.nome}, decidido_em = now()
        WHERE id = ${s.id} AND situacao = 'Pendente'
      `;
      return NextResponse.json({ ok: true });
    }

    let registroId: number;
    const existenteId = d.existenteId ? Number(d.existenteId) : null;
    if (s.cadastro === "projeto") {
      if (existenteId) {
        const [p] = await sql`UPDATE projetos SET ativo = true WHERE id = ${existenteId} RETURNING id`;
        if (!p) return NextResponse.json({ error: "Projeto não encontrado." }, { status: 404 });
        registroId = p.id;
      } else {
        const nome = normalizarNomeProjeto(d.nome);
        const igual = projetoComMesmoNome(nome, (await sql`SELECT id, nome FROM projetos`) as { id: number; nome: string }[]);
        if (igual) return NextResponse.json({ error: `Já existe o projeto "${igual.nome}". Aprove apontando para ele.`, existenteId: igual.id }, { status: 409 });
        const [p] = await sql`INSERT INTO projetos (nome, ativo, criado_por_email) VALUES (${nome}, true, ${u.email}) RETURNING id`;
        registroId = p.id;
      }
    } else if (s.cadastro === "unidade") {
      if (existenteId) {
        const [x] = await sql`SELECT id FROM unidades_organizacionais WHERE id = ${existenteId} AND ativo`;
        if (!x) return NextResponse.json({ error: "Unidade não encontrada ou inativa." }, { status: 404 });
        registroId = x.id;
      } else {
        const r = await criarUnidade(sql, { nome: d.nome, sigla: d.sigla, nivel: d.nivel ?? s.nivel, paiId: d.paiId !== undefined ? d.paiId : s.pai_id }, u.email);
        if ("erro" in r) return NextResponse.json({ error: r.erro }, { status: 400 });
        registroId = r.id;
      }
    } else {
      if (existenteId) {
        const [x] = await sql`UPDATE localidades SET ativo = true WHERE id = ${existenteId} RETURNING id`;
        if (!x) return NextResponse.json({ error: "Localidade não encontrada." }, { status: 404 });
        registroId = x.id;
      } else {
        const r = await criarLocalidade(sql, { nome: d.nome, tipo: d.tipo ?? s.tipo_localidade, cidade: d.cidade ?? s.cidade, uf: d.uf ?? s.uf }, u.email);
        if ("erro" in r) return NextResponse.json({ error: r.erro }, { status: 400 });
        registroId = r.id;
      }
    }
    await sql`
      UPDATE solicitacoes_cadastro SET situacao = 'Aprovada',
        projeto_id = ${s.cadastro === "projeto" ? registroId : null},
        unidade_id = ${s.cadastro === "unidade" ? registroId : null},
        localidade_id = ${s.cadastro === "localidade" ? registroId : null},
        decidido_por_email = ${u.email}, decidido_por_nome = ${u.nome}, decidido_em = now()
      WHERE id = ${s.id} AND situacao = 'Pendente'
    `;
    return NextResponse.json({ ok: true, registroId });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Erro ao decidir a solicitação." }, { status: 500 });
  }
}
