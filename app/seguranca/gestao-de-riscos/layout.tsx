import type { Metadata } from "next";
import RiscosShell from "@/components/riscos/RiscosShell";

// Marca do módulo: Carcará — Gestão de Riscos de TI. O ícone da aba vem de
// icon.svg nesta mesma pasta (convenção do Next.js por segmento).
export const metadata: Metadata = {
  title: {
    default: "Carcará — Gestão de Riscos de TI",
    template: "%s · Carcará",
  },
  description: "Carcará: registro, avaliação e tratamento de riscos de TI.",
};

// Moldura comum de todas as telas do Gestão de Riscos (menu lateral +
// barra superior). Ver components/riscos/RiscosShell.tsx.
export default function GestaoDeRiscosLayout({ children }: { children: React.ReactNode }) {
  return <RiscosShell>{children}</RiscosShell>;
}
