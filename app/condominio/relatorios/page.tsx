import { redirect } from "next/navigation";

// Os Relatórios foram substituídos pelo Resumo do mês.
export default function Relatorios() {
  redirect("/condominio/resumo");
}
