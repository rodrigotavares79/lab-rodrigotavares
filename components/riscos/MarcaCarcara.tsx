import { useId } from "react";

// Ícone da marca Carcará: cabeça estilizada da ave de rapina em perfil,
// dentro de um círculo. Paleta da marca: Carvão #1F1A17, Urucum #E8590C,
// Bico #F2A541, Areia #F6F3EE.
export const CORES_CARCARA = {
  carvao: "#1F1A17",
  urucum: "#E8590C",
  bico: "#F2A541",
  areia: "#F6F3EE",
} as const;

type Props = {
  tamanho?: number;
  // Com fundo: quadrado arredondado em Urucum (versão app/favicon).
  comFundo?: boolean;
  titulo?: string;
};

// Versão oficial: face Areia, olho com anel Urucum e mancha Urucum atrás do
// bico, sobre o quadrado arredondado Urucum.
export function IconeCarcara({ tamanho = 28, comFundo = true, titulo }: Props) {
  const id = useId().replace(/:/g, "");
  const { carvao, urucum, bico, areia } = CORES_CARCARA;
  return (
    <svg
      width={tamanho}
      height={tamanho}
      viewBox={comFundo ? "-19 -19 138 138" : "0 0 100 100"}
      role={titulo ? "img" : undefined}
      aria-label={titulo}
      aria-hidden={titulo ? undefined : true}
    >
      <defs>
        <clipPath id={`cc-${id}`}>
          <circle cx="50" cy="50" r="46" />
        </clipPath>
      </defs>
      {comFundo && <rect x="-19" y="-19" width="138" height="138" rx="18.4" fill={urucum} />}
      <circle cx="50" cy="50" r="46" fill={carvao} />
      <g clipPath={`url(#cc-${id})`}>
        <path d="M96 24 C72 13 44 16 30 32 L30 50 C32 64 44 78 62 96 L100 96 L100 24 Z" fill={areia} />
        <path d="M96 22 C72 12 44 16 30 32 C46 26 70 28 100 40 L100 22 Z" fill={carvao} />
        <path d="M30 32 L14 38 C9 41 10 48 16 50 L18 46 C21 49 26 51 32 50 Z" fill={bico} />
        <path d="M30 32 C36 33 40 38 38 46 C36 49 34 50 32 50 Z" fill={urucum} />
        <circle cx="50" cy="38" r="5.5" fill={urucum} />
        <circle cx="50" cy="38" r="3" fill={carvao} />
      </g>
    </svg>
  );
}

// Assinatura da marca no cabeçalho dos relatórios impressos (executivo e de
// assessment): ícone + CARCARÁ + "Gestão de Riscos de TI".
export function AssinaturaRelatorio() {
  return (
    <span className="report-brand report-brand-carcara">
      <IconeCarcara tamanho={26} />
      <span className="report-brand-nome">CARCARÁ</span>
      <span className="report-brand-sub">Gestão de Riscos de TI</span>
    </span>
  );
}
