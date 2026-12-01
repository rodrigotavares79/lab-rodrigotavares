import { redirect } from "next/navigation";

// O Catálogo de Serviços foi substituído pelas categorias em Configurações.
export default function CatalogoDeServicos() {
  redirect("/condominio/configuracoes");
}
