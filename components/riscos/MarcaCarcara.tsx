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
  // Cor da face (área clara da cabeça). Urucum na barra escura; Areia
  // sobre fundo laranja.
  face?: string;
  titulo?: string;
};

export function IconeCarcara({ tamanho = 28, face = CORES_CARCARA.urucum, titulo }: Props) {
  const id = useId().replace(/:/g, "");
  return (
    <svg
      width={tamanho}
      height={tamanho}
      viewBox="0 0 100 100"
      role={titulo ? "img" : undefined}
      aria-label={titulo}
      aria-hidden={titulo ? undefined : true}
    >
      <defs>
        <clipPath id={`cc-${id}`}>
          <circle cx="50" cy="50" r="46" />
        </clipPath>
      </defs>
      <circle cx="50" cy="50" r="46" fill={CORES_CARCARA.carvao} />
      <g clipPath={`url(#cc-${id})`}>
        <path d="M96 24 C72 13 44 16 30 32 L30 50 C32 64 44 78 62 96 L100 96 L100 24 Z" fill={face} />
        <path d="M96 22 C72 12 44 16 30 32 C46 26 70 28 100 40 L100 22 Z" fill={CORES_CARCARA.carvao} />
        <path d="M30 32 L14 38 C9 41 10 48 16 50 L18 46 C21 49 26 51 32 50 Z" fill={CORES_CARCARA.bico} />
        <circle cx="50" cy="38" r="4" fill={CORES_CARCARA.carvao} />
      </g>
    </svg>
  );
}
