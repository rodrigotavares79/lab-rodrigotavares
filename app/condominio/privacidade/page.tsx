import { redirect } from "next/navigation";

// A política mudou para um endereço público (/condominio-privacidade).
export default function PrivacidadeAntiga() {
  redirect("/condominio-privacidade");
}
