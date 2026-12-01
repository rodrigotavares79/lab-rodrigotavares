import { redirect } from "next/navigation";
import { getContextoCondominio } from "@/lib/condominioAuth";
import { fonteMono, fonteSans, fonteSerif } from "@/lib/condominioFonts";
import s from "../condominio/condominio.module.css";

export const dynamic = "force-dynamic";

// Administração da plataforma de condomínios: fora da moldura de um
// condomínio específico. Só para quem está em cond_admins_plataforma.
export default async function LayoutPlataforma({ children }: { children: React.ReactNode }) {
  const contexto = await getContextoCondominio();
  if (!contexto) redirect("/sign-in");
  if (!contexto.adminPlataforma) redirect("/condominio");
  return (
    <div className={`condominio-shell ${s.shell} ${fonteSerif.variable} ${fonteMono.variable} ${fonteSans.variable}`}>
      <div className={s.conteudo}>{children}</div>
    </div>
  );
}
