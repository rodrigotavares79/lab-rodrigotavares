"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { SignOutButton } from "@clerk/nextjs";
import s from "@/app/condominio/condominio.module.css";
import { NOME_CONDOMINIO } from "@/lib/condominioFonts";

type Props = {
  nomeCondominio?: string;
  nome: string;
  unidade: string | null;
  gerente: boolean;
  chamadosAbertos: number;
  naoLidas: number;
};

type Item = { rotulo: string; href: string; badge?: number; dica?: string; destaque?: boolean };

function plural(n: number, um: string, varios: string) {
  return `${n} ${n === 1 ? um : varios}`;
}

function iniciais(nome: string) {
  return nome.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("");
}

// Menu enxuto: o morador vê só Início, Chamados, Reservas e Avisos (abrir chamado é o botão
// em destaque nessas duas telas). A administração ganha um grupo próprio.
export default function CondominioSidebar({ nomeCondominio = NOME_CONDOMINIO, nome, unidade, gerente, chamadosAbertos, naoLidas }: Props) {
  const pathname = usePathname();

  const principais: Item[] = [
    {
      rotulo: "Início", href: "/condominio", badge: naoLidas,
      dica: plural(naoLidas, "aviso não lido", "avisos não lidos"),
      destaque: true,
    },
    {
      rotulo: "Chamados", href: "/condominio/chamados", badge: chamadosAbertos,
      // Para a administração o número é de chamados atrasados (em
      // vermelho); para o condômino, os chamados dele ainda em aberto.
      dica: gerente
        ? plural(chamadosAbertos, "chamado atrasado", "chamados atrasados")
        : plural(chamadosAbertos, "chamado seu em aberto", "chamados seus em aberto"),
      destaque: gerente,
    },
    { rotulo: "Reservas", href: "/condominio/reservas" },
    { rotulo: "Avisos", href: "/condominio/avisos" },
  ];
  const admin: Item[] = [
    { rotulo: "Relatórios", href: "/condominio/relatorios" },
    { rotulo: "Condôminos", href: "/condominio/condominos" },
    { rotulo: "Fornecedores", href: "/condominio/fornecedores" },
    { rotulo: "Configurações", href: "/condominio/configuracoes" },
  ];

  // "Abrir chamado" e o detalhe de um chamado contam como a seção Chamados.
  const ativo = (href: string) => {
    if (href === "/condominio") return pathname === href;
    if (href === "/condominio/chamados") {
      return pathname?.startsWith(href) || pathname?.startsWith("/condominio/novo-chamado");
    }
    return pathname?.startsWith(href);
  };

  const render = (it: Item) => (
    <Link key={it.href} href={it.href} className={`${s.menuItem} ${ativo(it.href) ? s.menuItemAtivo : ""}`}
      aria-current={ativo(it.href) ? "page" : undefined}>
      <span className={s.menuRotulo}>{it.rotulo}</span>
      {!!it.badge && (
        <span className={`${s.menuBadge} ${it.destaque ? "" : s.menuBadgeNeutro}`} title={it.dica}>
          <span aria-hidden="true">{it.badge}</span>
          <span className={s.somenteLeitor}>({it.dica})</span>
        </span>
      )}
    </Link>
  );

  return (
    <aside className={s.sidebar}>
      <Link href="/condominio" className={s.marca}>
        <span className={s.simbolo}>
          <span className={s.simboloBalao}>{nomeCondominio[0]}</span>
          <span className={s.simboloPonto} />
        </span>
        <span>
          <div className={s.marcaNome}>{nomeCondominio}</div>
          <div className={s.marcaTag}>Condomínio</div>
        </span>
      </Link>

      <nav className={s.menu} aria-label="Navegação do condomínio">
        {principais.map(render)}
        {gerente && (
          <>
            <div className={s.menuGrupo}>Administração</div>
            {admin.map(render)}
          </>
        )}
      </nav>

      <div className={s.usuario}>
        <span className={s.avatar}>{iniciais(nome)}</span>
        <span style={{ minWidth: 0 }}>
          <div className={s.usuarioNome}>{nome}</div>
          {unidade && <div className={s.usuarioUnidade}>{unidade}</div>}
        </span>
      </div>
      <div className={s.rodapeMenu}>
        <span className={s.rodapeLinks}>
          <SignOutButton redirectUrl="/sign-in">
            <button type="button" className={s.sair}>Sair</button>
          </SignOutButton>
          <a href="/condominio/privacidade" className={s.privacidade}>Privacidade</a>
          {gerente && <a href="/" className={s.privacidade}>Lab</a>}
        </span>
      </div>
    </aside>
  );
}
