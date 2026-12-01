import { NextRequest, NextResponse } from "next/server";
import { getUsuarioCondominio, podeGerirChamados } from "@/lib/condominioAuth";
import { conectar, getCondominioAtual } from "@/lib/condominioDados";
import { validarNome } from "@/lib/condominioRegras";

export const dynamic = "force-dynamic";

// Renomeia e/ou ativa/desativa uma categoria, torre ou unidade.
//   PATCH /api/condominio-config/{categorias|torres|unidades}/[id]  { nome?, ativo? }
// Nada é apagado: itens desativados somem da abertura de chamados e dos
// cadastros novos, mas continuam ligados aos chamados antigos.

const LIMITE_NOME: Record<string, { campo: string; max: number }> = {
  categorias: { campo: "Categoria", max: 60 },
  torres: { campo: "Torre/bloco", max: 60 },
  unidades: { campo: "Unidade", max: 40 },
};

export async function PATCH(request: NextRequest, props: { params: Promise<{ recurso: string; id: string }> }) {
  const { recurso, id } = await props.params;
  const regra = LIMITE_NOME[recurso];
  if (!regra) {
    return NextResponse.json({ error: "Cadastro desconhecido." }, { status: 404 });
  }
  if (!/^\d+$/.test(id ?? "")) {
    return NextResponse.json({ error: "Item inválido." }, { status: 400 });
  }
  try {
    const usuario = await getUsuarioCondominio();
    if (!usuario || !podeGerirChamados(usuario.perfil)) {
      return NextResponse.json({ error: "Só o síndico altera as configurações." }, { status: 403 });
    }
    const body = (await request.json()) ?? {};
    let nome: string | null = null;
    if (body.nome !== undefined) {
      const erro = validarNome(body.nome, regra.campo, regra.max);
      if (erro) return NextResponse.json({ error: erro }, { status: 400 });
      nome = String(body.nome).trim();
    }
    const ativo: boolean | null = body.ativo !== undefined ? Boolean(body.ativo) : null;
    if (nome === null && ativo === null) {
      return NextResponse.json({ error: "Nada para alterar." }, { status: 400 });
    }

    const sql = conectar();
    const condominio = await getCondominioAtual(sql, usuario.condominioId);

    // Desativar uma torre com unidades ativas deixaria moradores sem
    // unidade válida: pede para desativar as unidades antes.
    if (recurso === "torres" && ativo === false) {
      const ativas = (await sql`
        SELECT count(*)::int AS n FROM cond_unidades WHERE torre_id = ${Number(id)} AND ativo
      `) as { n: number }[];
      if (Number(ativas[0]?.n) > 0) {
        return NextResponse.json(
          { error: "Esta torre/bloco ainda tem unidades ativas. Desative as unidades dela antes." },
          { status: 400 }
        );
      }
    }

    let rows: Record<string, any>[];
    try {
      rows = (recurso === "categorias"
        ? await sql`
            UPDATE cond_categorias SET nome = COALESCE(${nome}::text, nome), ativo = COALESCE(${ativo}::boolean, ativo),
                   atualizado_em = now(), atualizado_por = ${usuario.email}
            WHERE id = ${Number(id)} AND condominio_id = ${condominio.id} RETURNING id
          `
        : recurso === "torres"
          ? await sql`
              UPDATE cond_torres SET nome = COALESCE(${nome}::text, nome), ativo = COALESCE(${ativo}::boolean, ativo)
              WHERE id = ${Number(id)} AND condominio_id = ${condominio.id} RETURNING id
            `
          : await sql`
              UPDATE cond_unidades SET nome = COALESCE(${nome}::text, nome), ativo = COALESCE(${ativo}::boolean, ativo)
              WHERE id = ${Number(id)} AND condominio_id = ${condominio.id} RETURNING id
            `) as Record<string, any>[];
    } catch (err) {
      if ((err as { code?: string })?.code === "23505") {
        return NextResponse.json({ error: "Já existe um item com esse nome." }, { status: 409 });
      }
      throw err;
    }
    if (rows.length === 0) {
      return NextResponse.json({ error: "Item não encontrado." }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Erro ao salvar a alteração." }, { status: 500 });
  }
}
