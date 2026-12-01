import { NextRequest, NextResponse } from "next/server";
import { getUsuarioCondominio, podeGerirChamados, podeVisualizarAdmin } from "@/lib/condominioAuth";
import { conectar, getCondominioAtual } from "@/lib/condominioDados";
import { lerAviso } from "@/lib/condominioAvisos";
import { emailsDosMoradores } from "@/lib/condominioAvisosServidor";
import { enviarEmailsIndividuais, htmlDoAviso } from "@/lib/condominioEmail";
import { hojeBrasilia } from "@/lib/condominioReservas";

export const dynamic = "force-dynamic";

// GET: avisos em exibição (todos os perfis). A administração recebe também
// os arquivados e os que já passaram da data de exibição.
export async function GET() {
  try {
    const usuario = await getUsuarioCondominio();
    if (!usuario) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    const sql = conectar();
    const condominio = await getCondominioAtual(sql, usuario.condominioId);
    const admin = podeVisualizarAdmin(usuario.perfil);
    const hoje = hojeBrasilia();
    const avisos = await sql`
      SELECT c.id, c.titulo, c.corpo, c.categoria, c.fixado, c.autor_nome, c.criado_em,
             to_char(c.exibir_ate, 'YYYY-MM-DD') AS exibir_ate, c.arquivado_em, c.atualizado_em,
             c.email_enviado_em, c.email_destinatarios,
             (l.comunicado_id IS NOT NULL) AS lido
      FROM comunicados c
      LEFT JOIN comunicados_leituras l ON l.comunicado_id = c.id AND l.usuario_email = ${usuario.email}
      WHERE c.condominio_id = ${condominio.id}
        AND (${admin}::boolean OR (c.arquivado_em IS NULL AND (c.exibir_ate IS NULL OR c.exibir_ate >= ${hoje}::date)))
      ORDER BY (c.arquivado_em IS NOT NULL), c.fixado DESC, c.criado_em DESC
      LIMIT 200
    `;
    return NextResponse.json({ avisos, hoje, podeEditar: podeGerirChamados(usuario.perfil) });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Erro ao carregar os avisos." }, { status: 500 });
  }
}

// POST: publica um aviso. { titulo, corpo, categoria, assinatura, fixado,
// exibirAte?, enviarEmail? }. Fixar um aviso desafixa os outros: o Início
// mostra um aviso fixado por vez.
export async function POST(request: NextRequest) {
  try {
    const usuario = await getUsuarioCondominio();
    if (!usuario || !podeGerirChamados(usuario.perfil)) {
      return NextResponse.json({ error: "Só o síndico publica avisos." }, { status: 403 });
    }
    const body = (await request.json()) ?? {};
    const entrada = lerAviso(body, hojeBrasilia());
    if (!entrada.ok) return NextResponse.json({ error: entrada.erro }, { status: 400 });
    const a = entrada.aviso;
    const sql = conectar();
    const condominio = await getCondominioAtual(sql, usuario.condominioId);

    const [, inseridos] = (await sql.transaction([
      sql`UPDATE comunicados SET fixado = false WHERE ${a.fixado}::boolean AND fixado AND condominio_id = ${condominio.id}`,
      sql`
        INSERT INTO comunicados (condominio_id, titulo, corpo, categoria, fixado, exibir_ate, autor_email, autor_nome)
        VALUES (${condominio.id}, ${a.titulo}, ${a.corpo}, ${a.categoria}, ${a.fixado}, ${a.exibirAte}::date, ${usuario.email}, ${a.assinatura})
        RETURNING id
      `,
    ])) as unknown as [unknown, Record<string, any>[]];
    const id = inseridos[0].id;

    // Quem publicou já leu.
    await sql`INSERT INTO comunicados_leituras (comunicado_id, usuario_email) VALUES (${id}, ${usuario.email}) ON CONFLICT DO NOTHING`;

    let enviados = 0;
    if (body.enviarEmail === true) {
      try {
        const emails = (await emailsDosMoradores(usuario.condominioId)).filter((e) => e !== usuario.email.toLowerCase());
        enviados = await enviarEmailsIndividuais(emails, `Aviso do condomínio: ${a.titulo}`, htmlDoAviso(a));
        await sql`UPDATE comunicados SET email_enviado_em = now(), email_destinatarios = ${enviados} WHERE id = ${id}`;
      } catch (err) {
        console.error("Falha ao enviar o aviso por e-mail:", err);
      }
    }

    return NextResponse.json({ ok: true, id, emailsEnviados: enviados });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Erro ao publicar o aviso." }, { status: 500 });
  }
}
