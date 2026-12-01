import { NextRequest, NextResponse } from "next/server";
import { getUsuarioCondominio, podeGerirChamados } from "@/lib/condominioAuth";
import { conectar, getCondominioAtual } from "@/lib/condominioDados";
import { gerarNomesUnidades, validarLoteUnidades, validarNome } from "@/lib/condominioRegras";

export const dynamic = "force-dynamic";

// Cadastro de categorias, torres e unidades pelo síndico ou conselheiro.
//   POST /api/condominio-config/categorias  { nome }
//   POST /api/condominio-config/torres      { nome }
//   POST /api/condominio-config/unidades    { torreId?, nome }                       — uma unidade
//   POST /api/condominio-config/unidades    { torreId?, andarInicial, andarFinal,
//                                             aptosPorAndar, prefixo }              — em lote
// Nada é apagado: itens deixam de valer sendo desativados (PATCH em [id]).

const RECURSOS = ["categorias", "torres", "unidades"] as const;
type Recurso = (typeof RECURSOS)[number];

function nomeDuplicado(err: unknown): boolean {
  return (err as { code?: string })?.code === "23505";
}

export async function POST(request: NextRequest, props: { params: Promise<{ recurso: string }> }) {
  const { recurso } = await props.params;
  if (!(RECURSOS as readonly string[]).includes(recurso)) {
    return NextResponse.json({ error: "Cadastro desconhecido." }, { status: 404 });
  }
  try {
    const usuario = await getUsuarioCondominio();
    if (!usuario || !podeGerirChamados(usuario.perfil)) {
      return NextResponse.json({ error: "Só o síndico ou um conselheiro altera as configurações." }, { status: 403 });
    }
    const body = (await request.json()) ?? {};
    const sql = conectar();
    const condominio = await getCondominioAtual(sql);

    if ((recurso as Recurso) === "categorias" || (recurso as Recurso) === "torres") {
      const campo = recurso === "categorias" ? "Categoria" : "Torre/bloco";
      const erro = validarNome(body.nome, campo, 60);
      if (erro) return NextResponse.json({ error: erro }, { status: 400 });
      const nome = String(body.nome).trim();
      try {
        const rows = recurso === "categorias"
          ? await sql`
              INSERT INTO cond_categorias (condominio_id, nome, ordem)
              VALUES (${condominio.id}, ${nome},
                      (SELECT COALESCE(max(ordem), 0) + 1 FROM cond_categorias WHERE condominio_id = ${condominio.id}))
              RETURNING id
            `
          : await sql`
              INSERT INTO cond_torres (condominio_id, nome, ordem)
              VALUES (${condominio.id}, ${nome},
                      (SELECT COALESCE(max(ordem), 0) + 1 FROM cond_torres WHERE condominio_id = ${condominio.id}))
              RETURNING id
            `;
        return NextResponse.json({ ok: true, id: (rows as Record<string, any>[])[0].id });
      } catch (err) {
        if (nomeDuplicado(err)) {
          return NextResponse.json({ error: `Já existe ${recurso === "categorias" ? "uma categoria" : "uma torre/bloco"} com esse nome.` }, { status: 409 });
        }
        throw err;
      }
    }

    // Unidades
    let torreId: number | null = null;
    if (body.torreId !== undefined && body.torreId !== null && body.torreId !== "") {
      torreId = Number(body.torreId);
      const torre = (await sql`
        SELECT id FROM cond_torres WHERE id = ${torreId} AND condominio_id = ${condominio.id} AND ativo
      `) as Record<string, any>[];
      if (!Number.isInteger(torreId) || torre.length === 0) {
        return NextResponse.json({ error: "Torre/bloco não encontrado ou desativado." }, { status: 400 });
      }
    }

    let nomes: string[];
    if (body.andarInicial !== undefined) {
      const lote = {
        andarInicial: Number(body.andarInicial),
        andarFinal: Number(body.andarFinal),
        aptosPorAndar: Number(body.aptosPorAndar),
        prefixo: typeof body.prefixo === "string" ? body.prefixo : "Apto",
      };
      const erro = validarLoteUnidades(lote);
      if (erro) return NextResponse.json({ error: erro }, { status: 400 });
      nomes = gerarNomesUnidades(lote);
    } else {
      const erro = validarNome(body.nome, "Unidade", 40);
      if (erro) return NextResponse.json({ error: erro }, { status: 400 });
      nomes = [String(body.nome).trim()];
    }

    // Unidades que já existem (mesmo nome na mesma torre) são ignoradas —
    // assim dá para gerar o lote de novo sem duplicar.
    const criadas = (await sql`
      INSERT INTO cond_unidades (condominio_id, torre_id, nome)
      SELECT ${condominio.id}, ${torreId}::int, n
      FROM unnest(${nomes}::text[]) AS n
      ON CONFLICT DO NOTHING
      RETURNING id
    `) as Record<string, any>[];

    return NextResponse.json({ ok: true, criadas: criadas.length, ignoradas: nomes.length - criadas.length });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Erro ao salvar o cadastro." }, { status: 500 });
  }
}
