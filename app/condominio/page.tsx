import Link from "next/link";
import { redirect } from "next/navigation";
import { getUsuarioCondominio, podeGerirChamados, podeVisualizarAdmin } from "@/lib/condominioAuth";
import { conectar, getCondominioAtual } from "@/lib/condominioDados";
import { estaAtrasado, estaEncerrado, tempoDesde } from "@/lib/condominioRegras";
import QuadroMensagens, { type Comunicado } from "@/components/condominio/QuadroMensagens";
import s from "./condominio.module.css";

export const dynamic = "force-dynamic";

type ChamadoResumo = { id: number; titulo: string; status: string; urgencia: string; prazo_sla: string | null; criado_em: string };
type Painel = { aguardando: number; atrasados: number; urgentes: number; concluidos30: number };

function corStatus(status: string) {
  if (status === "Aberto") return "#C8102E";
  if (estaEncerrado(status)) return "#6B7080";
  return "#1B2F6B";
}

// Atalho do painel do dia: número grande que leva à lista já filtrada.
function Indicador({ rotulo, valor, dica, href, alerta }: { rotulo: string; valor: number; dica: string; href: string; alerta?: boolean }) {
  return (
    <Link href={href} className={`${s.indicador} ${alerta && valor > 0 ? s.indicadorAlerta : ""}`}>
      <span className={s.indicadorRotulo}>{rotulo}</span>
      <span className={s.indicadorValor}>{valor}</span>
      <span className={s.indicadorDica}>{dica}</span>
    </Link>
  );
}

export default async function Condominio() {
  const usuario = await getUsuarioCondominio();
  if (!usuario) redirect("/sign-in");

  const admin = podeVisualizarAdmin(usuario.perfil);
  const sql = conectar();
  const condominio = await getCondominioAtual(sql);

  const [comunicados, chamados, painelRows] = await Promise.all([
    (sql`
      SELECT c.id, c.titulo, c.corpo, c.categoria, c.fixado, c.autor_nome, c.criado_em,
             (l.comunicado_id IS NOT NULL) AS lido
      FROM comunicados c
      LEFT JOIN comunicados_leituras l ON l.comunicado_id = c.id AND l.usuario_email = ${usuario.email}
      WHERE (c.condominio_id = ${condominio.id} OR c.condominio_id IS NULL)
        AND c.arquivado_em IS NULL
        AND (c.exibir_ate IS NULL OR c.exibir_ate >= (now() AT TIME ZONE 'America/Sao_Paulo')::date)
      ORDER BY c.fixado DESC, c.criado_em DESC
      LIMIT 30
    ` as unknown as Promise<Comunicado[]>).catch((err) => {
      console.error("Quadro de avisos indisponível:", err);
      return [] as Comunicado[];
    }),
    // Meus chamados: os em aberto primeiro; depois os encerrados mais recentes.
    sql`
      SELECT id, titulo, status, urgencia, prazo_sla, criado_em
      FROM chamados
      WHERE condominio_id = ${condominio.id} AND aberto_por_email = ${usuario.email}
      ORDER BY (status IN ('Concluído','Cancelado')), criado_em DESC
      LIMIT 5
    ` as unknown as Promise<ChamadoResumo[]>,
    admin
      ? (sql`
          SELECT
            count(*) FILTER (WHERE status = 'Aberto')::int AS aguardando,
            count(*) FILTER (WHERE status IN ('Aberto','Em andamento') AND prazo_sla < now())::int AS atrasados,
            count(*) FILTER (WHERE status IN ('Aberto','Em andamento') AND urgencia = 'Urgente')::int AS urgentes,
            count(*) FILTER (WHERE status = 'Concluído' AND atualizado_em >= now() - interval '30 days')::int AS concluidos30
          FROM chamados
          WHERE condominio_id = ${condominio.id}
        ` as unknown as Promise<Painel[]>)
      : Promise.resolve([] as Painel[]),
  ]);

  const painel = painelRows[0];
  const primeiroNome = usuario.nome.split(" ")[0];
  const hoje = new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long", timeZone: "America/Sao_Paulo" });

  return (
    <main className={s.main}>
      <header className={s.cabecalho}>
        <div>
          <div className={s.data}>{hoje}</div>
          <h1 className={s.saudacao}>Olá, {primeiroNome}.</h1>
        </div>
        <Link href="/condominio/novo-chamado" className={s.botaoPrimario}>
          <span style={{ fontSize: 18, lineHeight: 1 }}>+</span>Abrir chamado
        </Link>
      </header>

      {painel && (
        <section aria-label="Painel do dia" className={s.painelDia}>
          <Indicador rotulo="Aguardando atendimento" valor={painel.aguardando}
            dica="Abertos, ainda sem ninguém cuidando" href="/condominio/chamados?status=Aberto" alerta />
          <Indicador rotulo="Atrasados" valor={painel.atrasados}
            dica="Passaram do prazo de atendimento" href="/condominio/chamados?situacao=atrasados" alerta />
          <Indicador rotulo="Urgentes em aberto" valor={painel.urgentes}
            dica="Aguardando ou em andamento" href="/condominio/chamados?urgencia=Urgente" />
          <Indicador rotulo="Concluídos em 30 dias" valor={painel.concluidos30}
            dica="Resolvidos no último mês" href="/condominio/chamados?status=Concluído" />
        </section>
      )}

      <div className={s.grade}>
        <QuadroMensagens comunicados={comunicados} podePublicar={podeGerirChamados(usuario.perfil)} />

        <section className={`${s.cartao} ${s.lateral}`}>
          <div className={s.lateralTopo}>
            <h2 className={s.titulo} style={{ fontSize: 22 }}>Meus chamados</h2>
            <Link href="/condominio/chamados?meus=1" style={{ fontSize: 12, fontWeight: 500 }}>Ver todos</Link>
          </div>
          <div>
            {chamados.length === 0 && (
              <p className={s.meta}>Você ainda não abriu chamados. Viu algum problema? Use o botão “Abrir chamado”.</p>
            )}
            {chamados.map((c) => (
              <Link key={c.id} href={`/condominio/chamados/${c.id}`} className={s.chamado}>
                <span className={s.chamadoLinha}>
                  <span className={s.chamadoId}>#{c.id}{c.urgencia === "Urgente" ? " · Urgente" : ""}</span>
                  <span className={s.status} style={{ color: corStatus(c.status) }}>
                    <span className={s.statusPonto} />{c.status}
                  </span>
                </span>
                <span className={s.chamadoTitulo}>{c.titulo}</span>
                <span className={s.meta}>
                  Aberto {tempoDesde(c.criado_em)}
                  {estaAtrasado(c.prazo_sla, c.status) && <span className={s.atrasado}> · Atrasado</span>}
                </span>
              </Link>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
