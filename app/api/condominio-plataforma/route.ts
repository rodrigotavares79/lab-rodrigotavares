import { NextRequest, NextResponse } from "next/server";
import { conectar } from "@/lib/condominioDados";
import { exigirAdminPlataforma } from "@/lib/condominioPlataforma";
import { convidarSeNecessario } from "@/lib/condominioMembros";
import { CATEGORIAS_PADRAO, validarNome } from "@/lib/condominioRegras";

export const dynamic = "force-dynamic";

// GET: todos os condomínios, com números básicos.
export async function GET() {
  const admin = await exigirAdminPlataforma();
  if (!admin) return NextResponse.json({ error: "Acesso restrito ao administrador da plataforma." }, { status: 403 });
  try {
    const condominios = await conectar()`
      SELECT c.id, c.nome, c.ativo, c.criado_em,
        (SELECT count(*)::int FROM cond_membros m WHERE m.condominio_id = c.id AND m.ativo) AS membros,
        (SELECT count(*)::int FROM cond_unidades u WHERE u.condominio_id = c.id AND u.ativo) AS unidades,
        (SELECT count(*)::int FROM chamados h WHERE h.condominio_id = c.id AND h.status IN ('Aberto', 'Em andamento')) AS chamados_abertos,
        (SELECT string_agg(COALESCE(m.nome, m.email), ', ') FROM cond_membros m WHERE m.condominio_id = c.id AND m.ativo AND m.perfil = 'sindico') AS sindico,
        EXISTS (SELECT 1 FROM cond_membros m WHERE m.condominio_id = c.id AND m.ativo AND lower(m.email) = lower(${admin.email})) AS participo
      FROM cond_condominios c
      ORDER BY c.ativo DESC, c.nome
    `;
    return NextResponse.json({ condominios });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Erro ao carregar os condomínios." }, { status: 500 });
  }
}

// POST { nome, sindicoEmail }: cria o condomínio com as categorias padrão e
// o síndico, que recebe convite se ainda não tiver conta no Lab. O síndico
// configura o resto (torres, unidades, áreas, moradores).
export async function POST(request: NextRequest) {
  const admin = await exigirAdminPlataforma();
  if (!admin) return NextResponse.json({ error: "Acesso restrito ao administrador da plataforma." }, { status: 403 });
  try {
    const { nome, sindicoEmail } = (await request.json()) ?? {};
    const erroNome = validarNome(nome, "Nome do condomínio", 80);
    if (erroNome) return NextResponse.json({ error: erroNome }, { status: 400 });
    const email = typeof sindicoEmail === "string" ? sindicoEmail.trim().toLowerCase() : "";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return NextResponse.json({ error: "E-mail do síndico inválido." }, { status: 400 });

    const sql = conectar();
    const [criado] = (await sql.transaction([
      sql`
        WITH novo AS (
          INSERT INTO cond_condominios (nome, criado_por) VALUES (${String(nome).trim()}, ${admin.email}) RETURNING id
        ),
        cats AS (
          INSERT INTO cond_categorias (condominio_id, nome, ordem)
          SELECT novo.id, c.nome, c.ordem FROM novo, unnest(${CATEGORIAS_PADRAO}::text[]) WITH ORDINALITY AS c(nome, ordem)
        ),
        sind AS (
          INSERT INTO cond_membros (condominio_id, email, perfil, criado_por)
          SELECT novo.id, ${email}, 'sindico', ${admin.email} FROM novo
        )
        SELECT id FROM novo
      `,
    ])) as unknown as Record<string, any>[][];
    const id = criado[0].id;
    const convite = await convidarSeNecessario(email);
    return NextResponse.json({ ok: true, id, convite });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Erro ao criar o condomínio." }, { status: 500 });
  }
}
