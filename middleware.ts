import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

// Repassa o caminho da requisição para o servidor (header x-pathname; e
// x-search, com os parâmetros, para a rota de retorno do login — lib/session.ts).
// Com ele, lib/moduleAccess.ts confere o módulo contratado nas telas E nas
// ações de servidor (que chegam como POST para o caminho da própria tela).
function forward(request: NextRequest) {
  const headers = new Headers(request.headers);
  headers.set("x-pathname", request.nextUrl.pathname);
  headers.set("x-search", request.nextUrl.search);
  headers.set("x-supply-tab", request.nextUrl.searchParams.get("__supply_tab") === "1" || request.headers.get("sec-fetch-dest") === "iframe" ? "1" : "0");
  return NextResponse.next({ request: { headers } });
}

// Renova a sessão do Supabase quando o token vence: só aqui (e em Route
// Handlers) dá para gravar o cookie, e sem isso o refresh token rotacionado se
// perde e a pessoa é deslogada. Não consulta banco nem decide acesso nem
// redireciona: quem decide é requireSession() (lib/session.ts), com getUser().
export async function middleware(request: NextRequest) {
  let response = forward(request);
  if (!request.cookies.getAll().some(({ name }) => name.startsWith("sb-"))) return response;

  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, cacheHeaders) {
        // Na requisição (a tela já renderiza com o token novo) e na resposta (navegador).
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = forward(request);
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(cacheHeaders).forEach(([name, value]) => response.headers.set(name, value));
      },
    },
  });
  await supabase.auth.getClaims();
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\.(?:png|jpg|jpeg|gif|svg|webp|ico|css|js|map|woff2?|txt|xml)$).*)"],
};
