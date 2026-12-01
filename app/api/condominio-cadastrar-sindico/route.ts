import { NextRequest, NextResponse } from "next/server";
import { getUsuarioCondominio, podeCadastrarSindico } from "@/lib/condominioAuth";
import { conectar } from "@/lib/condominioDados";

export const dynamic = "force-dynamic";

const DESTINOS_VALIDOS = ["conselheiro", "condomino", "inativo"] as const;
type Destino = (typeof DESTINOS_VALIDOS)[number];

// Ação exclusiva do conselheiro-admin, dentro do prazo de 30 dias úteis:
// promove alguém do condomínio a síndico e decide o que fazer com o síndico
// atual (rebaixar para conselheiro/condômino, ou inativar — caso de síndico
// profissional que não é morador). "Inativar" remove só o vínculo com este
// condomínio; a conta no Lab continua (antes, o usuário era bloqueado no
// Clerk inteiro). Tudo numa transação.
export async function POST(request: NextRequest) {
  try {
    const usuario = await getUsuarioCondominio();
    if (!usuario || !podeCadastrarSindico(usuario)) {
      return NextResponse.json({ error: "Só o conselheiro-admin, dentro do prazo, pode cadastrar um novo síndico." }, { status: 403 });
    }
    const { novoSindicoUserId, destinoSindicoAtual } = (await request.json()) ?? {};
    const novoId = Number(novoSindicoUserId);
    if (!Number.isInteger(novoId)) return NextResponse.json({ error: "Selecione quem vai virar síndico." }, { status: 400 });
    if (destinoSindicoAtual && !DESTINOS_VALIDOS.includes(destinoSindicoAtual)) {
      return NextResponse.json({ error: `Destino inválido para o síndico atual. Use um de: ${DESTINOS_VALIDOS.join(", ")}.` }, { status: 400 });
    }
    const destino: Destino = destinoSindicoAtual || "condomino";
    const sql = conectar();
    const cid = usuario.condominioId;

    const novo = (await sql`
      SELECT id, perfil FROM cond_membros WHERE id = ${novoId} AND condominio_id = ${cid} AND ativo
    `) as Record<string, any>[];
    if (novo.length === 0) return NextResponse.json({ error: "Pessoa não encontrada neste condomínio." }, { status: 404 });
    if (novo[0].perfil === "sindico") return NextResponse.json({ error: "Esta pessoa já é o síndico." }, { status: 400 });

    await sql.transaction([
      destino === "inativo"
        ? sql`UPDATE cond_membros SET ativo = false, perfil = 'condomino', atualizado_em = now(), atualizado_por = ${usuario.email}
              WHERE condominio_id = ${cid} AND ativo AND perfil = 'sindico'`
        : sql`UPDATE cond_membros SET perfil = ${destino}, atualizado_em = now(), atualizado_por = ${usuario.email}
              WHERE condominio_id = ${cid} AND ativo AND perfil = 'sindico'`,
      sql`UPDATE cond_membros SET perfil = 'sindico', conselheiro_admin_prazo_ate = NULL, conselheiro_admin_avisado = false,
                 atualizado_em = now(), atualizado_por = ${usuario.email}
          WHERE id = ${novoId}`,
    ]);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Erro ao cadastrar o novo síndico." }, { status: 500 });
  }
}
