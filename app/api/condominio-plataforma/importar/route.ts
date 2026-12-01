import { NextRequest, NextResponse } from "next/server";
import { clerkClient } from "@clerk/nextjs/server";
import { conectar } from "@/lib/condominioDados";
import { exigirAdminPlataforma } from "@/lib/condominioPlataforma";
import { ehUsuarioDoCondominio } from "@/lib/condominioAvisos";
import { parsePerfilCondominio } from "@/lib/condominioAuth";
import { ehViolacaoUnica } from "@/lib/condominioMembros";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// POST { condominioId }: traz para cond_membros os vínculos que a versão
// antiga gravava no Clerk (perfilCondominio, unidadeCondominio[Id],
// prazo do conselheiro-admin). Pode rodar mais de uma vez: quem já tem
// vínculo naquele condomínio é mantido como está. Se o condomínio já tiver
// síndico (ou conselheiro-admin), o importado com o mesmo papel entra como
// condômino e aparece no relatório.
export async function POST(request: NextRequest) {
  const admin = await exigirAdminPlataforma();
  if (!admin) return NextResponse.json({ error: "Acesso restrito ao administrador da plataforma." }, { status: 403 });
  try {
    const { condominioId } = (await request.json()) ?? {};
    const cid = Number(condominioId);
    const sql = conectar();
    const cond = (await sql`SELECT id FROM cond_condominios WHERE id = ${cid}`) as unknown[];
    if (!Number.isInteger(cid) || cond.length === 0) return NextResponse.json({ error: "Condomínio não encontrado." }, { status: 400 });

    const unidades = (await sql`
      SELECT u.id, u.nome, t.nome AS torre FROM cond_unidades u LEFT JOIN cond_torres t ON t.id = u.torre_id
      WHERE u.condominio_id = ${cid} AND u.ativo
    `) as Record<string, any>[];
    const porId = new Map(unidades.map((u) => [Number(u.id), Number(u.id)]));
    const porRotulo = new Map<string, number[]>();
    for (const u of unidades) {
      for (const rot of [u.nome, u.torre ? `${u.torre}, ${u.nome}` : null]) {
        if (!rot) continue;
        const k = String(rot).toLowerCase();
        porRotulo.set(k, [...(porRotulo.get(k) ?? []), Number(u.id)]);
      }
    }

    const client = await clerkClient();
    const relatorio = { importados: 0, jaExistiam: 0, rebaixados: [] as string[], semUnidade: 0 };
    for (let offset = 0; offset < 5000; offset += 500) {
      const { data } = await client.users.getUserList({ limit: 500, offset });
      for (const u of data) {
        const meta = (u.publicMetadata ?? {}) as Record<string, unknown>;
        if (u.banned || !ehUsuarioDoCondominio(meta)) continue;
        const email = (u.emailAddresses.find((e) => e.id === u.primaryEmailAddressId)?.emailAddress ?? u.emailAddresses[0]?.emailAddress ?? "").toLowerCase();
        if (!email) continue;
        const nome = u.fullName || email;
        let perfil = parsePerfilCondominio(meta);
        let unidadeId: number | null = porId.get(Number(meta.unidadeCondominioId)) ?? null;
        if (!unidadeId && typeof meta.unidadeCondominio === "string") {
          const candidatos = porRotulo.get(meta.unidadeCondominio.toLowerCase()) ?? [];
          if (candidatos.length === 1) unidadeId = candidatos[0];
        }
        if (!unidadeId) relatorio.semUnidade++;
        const prazo = perfil === "conselheiro_admin" && typeof meta.conselheiroAdminPrazoAte === "string" ? meta.conselheiroAdminPrazoAte : null;

        for (let tentativa = 0; tentativa < 2; tentativa++) {
          try {
            const r = (await sql`
              INSERT INTO cond_membros (condominio_id, email, nome, clerk_user_id, perfil, unidade_id, conselheiro_admin_prazo_ate, criado_por)
              VALUES (${cid}, ${email}, ${nome}, ${u.id}, ${perfil}, ${unidadeId}, ${prazo}::timestamptz, ${"importação: " + admin.email})
              ON CONFLICT (condominio_id, lower(email)) DO NOTHING
              RETURNING id
            `) as unknown[];
            if (r.length > 0) relatorio.importados++;
            else relatorio.jaExistiam++;
            break;
          } catch (err) {
            if (tentativa === 0 && (ehViolacaoUnica(err, "uq_cond_membros_sindico") || ehViolacaoUnica(err, "uq_cond_membros_cons_admin"))) {
              relatorio.rebaixados.push(`${nome} (${perfil} → condômino)`);
              perfil = "condomino";
              continue;
            }
            throw err;
          }
        }
      }
      if (data.length < 500) break;
    }
    return NextResponse.json({ ok: true, ...relatorio });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Erro ao importar os usuários." }, { status: 500 });
  }
}
