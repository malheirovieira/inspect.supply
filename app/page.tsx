import { redirect } from "next/navigation";

// Raiz: o sistema começa no Início (sem sessão, a moldura manda ao login).
export default function RootPage() {
  redirect("/dashboard");
}
