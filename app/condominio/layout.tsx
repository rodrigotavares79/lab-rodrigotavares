import { redirect } from "next/navigation";
import { verificarAlertasSla } from "@/lib/condominioAlertaSla";
import { neon } from "@neondatabase/serverless";
import { getContextoCondominio, podeVisualizarAdmin } from "@/lib/condominioAuth";
import { getCondominioAtual } from "@/lib/condominioDados";
import { fonteMono, fonteSans, fonteSerif } from "@/lib/condominioFonts";
import CondominioSidebar from "@/components/condominio/CondominioSidebar";
import s from "./condominio.module.css";

export const dynamic = "force-dynamic";

// Moldura comum de todas as telas do Gestão de Condomínio: menu lateral
// fixo + área de conteúdo com o tema do condomínio. O cabeçalho e o
// rodapé globais do lab são escondidos via `.condominio-shell` (globals.css).
export default async function CondominioLayout({ children }: { children: React.ReactNode }) {
  const contexto = await getContextoCondominio();
  if (!contexto) redirect("/sign-in");
  const usuario = contexto.usuario;

  // Logado, mas sem vínculo ativo com nenhum condomínio: não entra.
  if (!usuario) {
    return (
      <div className={`condominio-shell ${s.shell} ${fonteSerif.variable} ${fonteMono.variable} ${fonteSans.variable}`}>
        <main className={s.main} style={{ maxWidth: 640 }}>
          <h1 className={s.saudacao}>Sem acesso a um condomínio</h1>
          <p>
            O e-mail <strong>{contexto.email}</strong> ainda não está vinculado a nenhum condomínio.
            Peça ao síndico do seu condomínio para adicionar você em Condôminos.
          </p>
          {contexto.adminPlataforma && (
            <p><a href="/condominio-plataforma">Ir para a administração da plataforma</a></p>
          )}
          <p><a href="/condominio-privacidade">Política de privacidade</a> · <a href="/">Voltar ao Lab</a></p>
        </main>
      </div>
    );
  }

  // Síndico, conselheiro e conselheiro-admin veem o menu da administração
  // (o conselheiro só consulta; quem edita é o síndico).
  const gerente = podeVisualizarAdmin(usuario.perfil);

  // Verificação de prazos vencidos "pegando carona" no uso do sistema: no
  // máximo uma a cada 10 minutos (a reserva no banco descarta as demais
  // na hora). Falha aqui nunca impede a página de abrir.
  try {
    await verificarAlertasSla({ intervaloMinimoMinutos: 10 });
  } catch (err) {
    console.error("Verificação de alertas de SLA falhou:", err);
  }

  let chamadosAbertos = 0;
  let naoLidas = 0;
  let nomeCondominio: string | undefined;
  try {
    const sql = neon(process.env.DATABASE_URL!, { fetchOptions: { cache: "no-store" } });
    nomeCondominio = (await getCondominioAtual(sql, usuario.condominioId).catch(() => null))?.nome;
    const [abertos, mensagens] = await Promise.all([
      // Síndico/conselheiro: chamados de todo o condomínio com prazo vencido
      // (atrasados)
      // (o que pede ação). Demais: os próprios chamados ainda em aberto.
      gerente
        ? sql`
            SELECT count(*)::int AS n FROM chamados
            WHERE condominio_id = ${usuario.condominioId}
              AND status NOT IN ('Concluído','Cancelado') AND prazo_sla < now()
          `
        : sql`
            SELECT count(*)::int AS n FROM chamados
            WHERE condominio_id = ${usuario.condominioId}
              AND aberto_por_email = ${usuario.email} AND status NOT IN ('Concluído','Cancelado')
          `,
      sql`
        SELECT count(*)::int AS n FROM comunicados c
        WHERE c.condominio_id = ${usuario.condominioId}
          AND c.arquivado_em IS NULL
          AND (c.exibir_ate IS NULL OR c.exibir_ate >= (now() AT TIME ZONE 'America/Sao_Paulo')::date)
          AND NOT EXISTS (
          SELECT 1 FROM comunicados_leituras l
          WHERE l.comunicado_id = c.id AND l.usuario_email = ${usuario.email}
        )
      `.catch(() => [{ n: 0 }]),
    ]);
    chamadosAbertos = Number(abertos[0]?.n ?? 0);
    naoLidas = Number(mensagens[0]?.n ?? 0);
  } catch (err) {
    console.error("Contadores do menu do condomínio indisponíveis:", err);
  }

  return (
    <div className={`condominio-shell ${s.shell} ${fonteSerif.variable} ${fonteMono.variable} ${fonteSans.variable}`}>
      <CondominioSidebar nomeCondominio={nomeCondominio ?? usuario.condominioNome} nome={usuario.nome} unidade={usuario.unidade} gerente={gerente}
        chamadosAbertos={chamadosAbertos} naoLidas={naoLidas}
        condominioId={usuario.condominioId}
        vinculos={contexto.vinculos.map((v) => ({ condominioId: v.condominioId, nome: v.condominioNome }))}
        adminPlataforma={contexto.adminPlataforma} />
      <div className={s.conteudo}>{children}</div>
    </div>
  );
}
