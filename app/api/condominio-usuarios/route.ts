import { NextRequest, NextResponse } from "next/server";
import { getUsuarioCondominio, podeGerirChamados, podeVisualizarAdmin, ehPerfil, adicionarDiasUteis } from "@/lib/condominioAuth";
import { conectar, validarUnidadeInformada } from "@/lib/condominioDados";
import { convidarSeNecessario, ehViolacaoUnica, listarMembros } from "@/lib/condominioMembros";

export const dynamic = "force-dynamic";

const MSG_SINDICO = "Já existe um síndico neste condomínio. Para trocar, cadastre um conselheiro-admin e use a ação \"Cadastrar Síndico\".";
const MSG_CONS_ADMIN = "Já existe um conselheiro-admin ativo. Renove o prazo dele em vez de eleger outro.";

// Moradores e administração do condomínio em que o usuário está
// trabalhando (cond_membros). Síndico edita; conselheiro e conselheiro-admin
// só visualizam.
export async function GET() {
  try {
    const usuario = await getUsuarioCondominio();
    if (!usuario || !podeVisualizarAdmin(usuario.perfil)) {
      return NextResponse.json({ error: "Só a administração do condomínio vê esta lista." }, { status: 403 });
    }
    const usuarios = await listarMembros(conectar(), usuario.condominioId);
    return NextResponse.json({ usuarios, perfil: usuario.perfil, meuId: usuario.id });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Erro ao buscar usuários." }, { status: 500 });
  }
}

// Adiciona uma pessoa ao condomínio. Se ela ainda não tem conta no Lab,
// recebe o convite por e-mail; se já tem (por exemplo, mora em outro
// condomínio do sistema), passa a ver este também.
export async function POST(request: NextRequest) {
  try {
    const usuario = await getUsuarioCondominio();
    if (!usuario || !podeGerirChamados(usuario.perfil)) {
      return NextResponse.json({ error: "Só o síndico convida condôminos." }, { status: 403 });
    }
    const { email, perfil, unidadeId } = (await request.json()) ?? {};
    const emailLimpo = typeof email === "string" ? email.trim().toLowerCase() : "";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailLimpo)) {
      return NextResponse.json({ error: "E-mail inválido." }, { status: 400 });
    }
    if (!ehPerfil(perfil)) return NextResponse.json({ error: "Perfil inválido." }, { status: 400 });

    const sql = conectar();
    const unidade = await validarUnidadeInformada(sql, usuario.condominioId, unidadeId);
    if (!unidade.ok) return NextResponse.json({ error: unidade.erro }, { status: 400 });

    const prazo = perfil === "conselheiro_admin" ? adicionarDiasUteis(new Date(), 30).toISOString() : null;
    try {
      // Reativa o vínculo se a pessoa já foi removida antes.
      await sql`
        INSERT INTO cond_membros (condominio_id, email, perfil, unidade_id, conselheiro_admin_prazo_ate, criado_por)
        VALUES (${usuario.condominioId}, ${emailLimpo}, ${perfil}, ${unidade.unidade?.id ?? null}, ${prazo}::timestamptz, ${usuario.email})
        ON CONFLICT (condominio_id, lower(email)) DO UPDATE SET
          ativo = true, perfil = EXCLUDED.perfil, unidade_id = EXCLUDED.unidade_id,
          conselheiro_admin_prazo_ate = EXCLUDED.conselheiro_admin_prazo_ate, conselheiro_admin_avisado = false,
          atualizado_em = now(), atualizado_por = ${usuario.email}
        WHERE NOT cond_membros.ativo
      `;
    } catch (err) {
      if (ehViolacaoUnica(err, "uq_cond_membros_sindico")) return NextResponse.json({ error: MSG_SINDICO }, { status: 409 });
      if (ehViolacaoUnica(err, "uq_cond_membros_cons_admin")) return NextResponse.json({ error: MSG_CONS_ADMIN }, { status: 409 });
      throw err;
    }
    const existe = (await sql`
      SELECT 1 FROM cond_membros WHERE condominio_id = ${usuario.condominioId} AND lower(email) = ${emailLimpo} AND ativo
    `) as unknown[];
    if (existe.length === 0) return NextResponse.json({ error: "Não foi possível adicionar este e-mail." }, { status: 500 });

    const resultado = await convidarSeNecessario(emailLimpo);
    return NextResponse.json({ ok: true, convite: resultado });
  } catch (err: any) {
    console.error(err);
    const mensagem = err?.errors?.[0]?.longMessage || "Erro ao convidar o usuário.";
    return NextResponse.json({ error: mensagem }, { status: 500 });
  }
}
