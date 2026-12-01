import { fonteMono, fonteSans, fonteSerif } from "@/lib/condominioFonts";
import s from "../condominio/condominio.module.css";

// Política de privacidade do Gestão de Condomínio: pública (sem login), para
// que o morador possa ler antes de aceitar o convite. Fica fora da moldura
// /condominio, que exige vínculo com um condomínio.
export default function LayoutPrivacidade({ children }: { children: React.ReactNode }) {
  return (
    <div className={`condominio-shell ${s.shell} ${fonteSerif.variable} ${fonteMono.variable} ${fonteSans.variable}`}>
      <div className={s.conteudo}>{children}</div>
    </div>
  );
}
