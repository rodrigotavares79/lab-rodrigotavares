import { NextRequest, NextResponse } from "next/server";
import { exigirPermissao } from "@/lib/riscosAuth";
import { sqlAuditado } from "@/lib/sqlAuditado";
import {
  LIMITE_LINHAS,
  mapearLinhas,
  ordemDeGravacao,
  planejarLista,
  planejarUnidades,
  type CadastroImportavel,
  type Plano,
  type UnidadeExistente,
} from "@/lib/importacaoCadastros";

export const dynamic = "force-dynamic";

const CADASTROS: CadastroImportavel[] = ["unidade", "localidade", "projeto"];

// B31 · POST: importação em lote (Administrador e CISO).
// Corpo: { cadastro, linhas: [{cabeçalho: valor}], simular }.
// simular=true devolve só o plano (prévia, nada é gravado); simular=false
// grava as linhas válidas e devolve o plano com o resultado de cada uma.
// Linhas com erro e as que já existem nunca são gravadas.
export async function POST(request: NextRequest) {
  const guarda = await exigirPermissao("gerirUsuarios");
  if (guarda.resposta) return guarda.resposta;
  try {
    const d = await request.json().catch(() => ({}));
    const cadastro = d?.cadastro as CadastroImportavel;
    if (!CADASTROS.includes(cadastro)) return NextResponse.json({ error: "Cadastro inválido." }, { status: 400 });
    if (!Array.isArray(d.linhas) || d.linhas.length === 0) return NextResponse.json({ error: "O arquivo não tem linhas de dados." }, { status: 400 });
    if (d.linhas.length > LIMITE_LINHAS) return NextResponse.json({ error: `Até ${LIMITE_LINHAS} linhas por arquivo; divida a lista.` }, { status: 400 });

    const { linhas, faltando } = mapearLinhas(cadastro, d.linhas);
    if (faltando) return NextResponse.json({ error: faltando }, { status: 400 });

    const sql = sqlAuditado(guarda.usuario);
    const email = guarda.usuario.email;
    let plano: Plano;
    if (cadastro === "unidade") {
      const existentes = (await sql`SELECT id, nome, sigla, nivel, pai_id, ativo FROM unidades_organizacionais`) as UnidadeExistente[];
      plano = planejarUnidades(linhas, existentes);
    } else {
      const existentes = (cadastro === "projeto"
        ? await sql`SELECT nome, ativo FROM projetos`
        : await sql`SELECT nome, ativo FROM localidades`) as { nome: string; ativo: boolean }[];
      plano = planejarLista(cadastro, linhas, existentes);
    }
    if (d.simular !== false) return NextResponse.json({ plano, gravado: false });

    // Grava na ordem certa (mães antes das filhas) e guarda o id de cada
    // unidade nova para as filhas que apontam para ela.
    const idNovo = new Map<number, number>();
    let gravados = 0;
    for (const i of ordemDeGravacao(plano)) {
      const item = plano.itens[i];
      const x = item.dados;
      try {
        if (cadastro === "unidade") {
          const pai = x.pai as { existente: number } | { novo: number } | null;
          const paiId = pai === null ? null : "existente" in pai ? pai.existente : idNovo.get(pai.novo) ?? null;
          if (pai && paiId === null) throw new Error("A unidade-mãe não foi gravada.");
          const [u] = await sql`
            INSERT INTO unidades_organizacionais (nome, sigla, nivel, pai_id, responsavel_nome, responsavel_email, criado_por_email)
            VALUES (${x.nome}, ${x.sigla}, ${x.nivel}, ${paiId}, ${x.responsavelNome}, ${x.responsavelEmail}, ${email})
            RETURNING id`;
          idNovo.set(i, u.id);
        } else if (cadastro === "localidade") {
          await sql`
            INSERT INTO localidades (nome, tipo, cidade, uf, criado_por_email)
            VALUES (${x.nome}, ${x.tipo}, ${x.cidade}, ${x.uf}, ${email})`;
        } else {
          await sql`
            INSERT INTO projetos (nome, descricao, ativo, criado_por_email)
            VALUES (${x.nome}, ${x.descricao}, true, ${email})`;
        }
        gravados++;
      } catch (err: any) {
        console.error(err);
        const duplicado = String(err?.message ?? "").includes("duplicate") || err?.code === "23505";
        Object.assign(item, { situacao: "erro", motivo: duplicado ? "Já cadastrado por outra pessoa durante a importação." : "Não foi possível gravar esta linha." });
      }
    }
    plano.criar = gravados;
    plano.erros = plano.itens.filter((i) => i.situacao === "erro").length;
    return NextResponse.json({ plano, gravado: true });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Erro ao importar o arquivo." }, { status: 500 });
  }
}
