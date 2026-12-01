"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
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
  condominioId?: number;
  vinculos?: { condominioId: number; nome: string }[];
  adminPlataforma?: boolean;
};

// Troca o condomínio de trabalho (quem participa de mais de um).
function TrocaCondominio({ atual, vinculos }: { atual: number; vinculos: { condominioId: number; nome: string }[] }) {
  const [trocando, setTrocando] = useState(false);
  async function trocar(id: number) {
    if (id === atual) return;
    setTrocando(true);
    const res = await fetch("/api/condominio-ativo", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ condominioId: id }),
    });
    if (res.ok) window.location.href = "/condominio";
    else setTrocando(false);
  }
  return (
    <select className={s.trocaCondominio} value={atual} disabled={trocando}
      onChange={(e) => trocar(Number(e.target.value))} aria-label="Trocar de condomínio">
      {vinculos.map((v) => <option key={v.condominioId} value={v.condominioId}>{v.nome}</option>)}
    </select>
  );
}

type Item = { rotulo: string; href: string; badge?: number; dica?: string; destaque?: boolean };

function plural(n: number, um: string, varios: string) {
  return `${n} ${n === 1 ? um : varios}`;
}

function iniciais(nome: string) {
  return nome.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("");
}

// Menu enxuto: o morador vê só Início, Chamados, Reservas, Avisos e Documentos (abrir chamado é o botão
// em destaque nessas duas telas). A administração ganha um grupo próprio.
export default function CondominioSidebar({
  nomeCondominio = NOME_CONDOMINIO, nome, unidade, gerente, chamadosAbertos, naoLidas,
  condominioId, vinculos = [], adminPlataforma = false,
}: Props) {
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
    { rotulo: "Documentos", href: "/condominio/documentos" },
  ];
  const admin: Item[] = [
    { rotulo: "Resumo do mês", href: "/condominio/resumo" },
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

      {condominioId && vinculos.length > 1 && <TrocaCondominio atual={condominioId} vinculos={vinculos} />}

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
          {adminPlataforma && <a href="/condominio-plataforma" className={s.privacidade}>Plataforma</a>}
          {gerente && <a href="/" className={s.privacidade}>Lab</a>}
        </span>
      </div>
    </aside>
  );
}
