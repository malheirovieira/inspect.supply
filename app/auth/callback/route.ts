import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

// Callback do Supabase Auth (fluxo PKCE do @supabase/ssr): troca o `code` da
// URL por uma sessão, gravando os cookies. Usado pelo "Esqueceu a senha?"
// (recuperar-senha/page.tsx), que volta com ?next=/recuperar-senha/nova-senha.
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  // Só caminho local — nunca uma URL absoluta (open redirect).
  const nextParam = searchParams.get("next") ?? "/dashboard";
  const next = nextParam.startsWith("/") && !nextParam.startsWith("//") ? nextParam : "/dashboard";
  const failure = `${origin}/recuperar-senha?erro=link_invalido`;

  // Sem code ou troca falhou (link expirado/já usado).
  if (!code) return NextResponse.redirect(failure);
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) return NextResponse.redirect(failure);
  return NextResponse.redirect(`${origin}${next}`);
}
