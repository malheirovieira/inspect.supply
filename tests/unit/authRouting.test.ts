import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import nextConfig from "../../next.config.mjs";
import { middleware } from "../../middleware";

const { createServerClient, getClaims } = vi.hoisted(() => ({ createServerClient: vi.fn(), getClaims: vi.fn() }));
vi.mock("@supabase/ssr", () => ({ createServerClient }));

type CookieAdapter = { setAll: (cookies: { name: string; value: string; options: object }[], headers: Record<string, string>) => void };

// Simula o Supabase renovando a sessão durante getClaims().
function refreshesSession(value: string) {
  createServerClient.mockImplementation((_url: string, _key: string, { cookies }: { cookies: CookieAdapter }) => ({
    auth: {
      getClaims: getClaims.mockImplementation(async () => {
        cookies.setAll([{ name: "sb-ref-auth-token", value, options: { path: "/", maxAge: 3600 } }], { "Cache-Control": "private, no-store" });
        return { data: null, error: null };
      }),
    },
  }));
}

const request = (path: string, cookie?: string) => new NextRequest(`http://localhost:3100${path}`, { headers: cookie ? { cookie } : {} });

describe("next.config", () => {
  it("não tem redirecionamento de uma rota para ela mesma (ERR_TOO_MANY_REDIRECTS no /login)", async () => {
    const rules = (await nextConfig.redirects?.()) ?? [];
    for (const rule of rules) expect(rule.source).not.toBe(rule.destination);
  });
});

describe("middleware", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://supabase.test");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "chave-publica");
  });

  it("nunca redireciona: quem decide o acesso é requireSession()", async () => {
    refreshesSession("novo");
    for (const response of [await middleware(request("/login")), await middleware(request("/dashboard")), await middleware(request("/dashboard", "sb-ref-auth-token=velho"))]) {
      expect(response.headers.get("location")).toBeNull();
      expect(response.headers.get("x-middleware-next")).toBe("1");
    }
  });

  it("sem cookie de sessão não chama o Supabase", async () => {
    await middleware(request("/login"));
    expect(createServerClient).not.toHaveBeenCalled();
  });

  it("repassa o caminho e os parâmetros para o servidor", async () => {
    const response = await middleware(request("/configuracoes?__supply_tab=1"));
    expect(response.headers.get("x-middleware-request-x-pathname")).toBe("/configuracoes");
    expect(response.headers.get("x-middleware-request-x-search")).toBe("?__supply_tab=1");
    expect(response.headers.get("x-middleware-request-x-supply-tab")).toBe("1");
  });

  it("sessão renovada vai para a resposta (navegador) e para a requisição (tela), sem cache", async () => {
    refreshesSession("novo");
    const response = await middleware(request("/dashboard?a=1", "sb-ref-auth-token=velho"));
    expect(response.cookies.get("sb-ref-auth-token")?.value).toBe("novo");
    expect(response.headers.get("x-middleware-request-cookie")).toContain("sb-ref-auth-token=novo");
    expect(response.headers.get("x-middleware-request-x-pathname")).toBe("/dashboard");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });

  it("sessão sem renovação segue igual, sem gravar cookie", async () => {
    createServerClient.mockReturnValue({ auth: { getClaims } });
    getClaims.mockResolvedValue({ data: null, error: null });
    const response = await middleware(request("/dashboard", "sb-ref-auth-token=valido"));
    expect(getClaims).toHaveBeenCalledOnce();
    expect(response.cookies.getAll()).toEqual([]);
  });
});
