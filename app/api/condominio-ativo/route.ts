import { NextRequest, NextResponse } from "next/server";
import { COOKIE_CONDOMINIO, getContextoCondominio } from "@/lib/condominioAuth";

export const dynamic = "force-dynamic";

// Troca o condomínio em que o usuário está trabalhando. Só aceita um
// condomínio com o qual ele tem vínculo ativo; o cookie é conferido de novo
// a cada requisição (lib/condominioAuth.ts).
export async function POST(request: NextRequest) {
  const contexto = await getContextoCondominio();
  if (!contexto) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  const { condominioId } = (await request.json().catch(() => ({}))) ?? {};
  const id = Number(condominioId);
  if (!contexto.vinculos.some((v) => v.condominioId === id)) {
    return NextResponse.json({ error: "Você não participa deste condomínio." }, { status: 403 });
  }
  const resposta = NextResponse.json({ ok: true });
  resposta.cookies.set(COOKIE_CONDOMINIO, String(id), {
    httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 365,
  });
  return resposta;
}
