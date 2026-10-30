import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { landingFor } from "@/lib/auth/postLogin";

// Destino depois do login: o formulário de login (e a troca de senha
// obrigatória) mandam para cá, e o servidor decide com a sessão — regras em
// lib/auth/postLogin.ts. Não desenha nada.
export const dynamic = "force-dynamic";

export default async function PostLoginDestination({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const session = await getSession();
  const { next } = await searchParams;
  if (!session) redirect("/login");
  redirect(landingFor({ next }));
}
