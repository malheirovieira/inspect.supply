import { describe, expect, it } from "vitest";
import { POST_LOGIN_PATH, STAFF_LANDING, landingFor, loginPathFor, postLoginHref, safeReturnPath } from "@/lib/auth/postLogin";

describe("destino depois do login", () => {
  it("sem rota de retorno, todos abrem no Supply News", () => {
    expect(landingFor({ next: null })).toBe(STAFF_LANDING);
    expect(STAFF_LANDING).toBe("/novidades");
  });

  it("rota de retorno tem prioridade", () => {
    expect(landingFor({ next: "/produtos?status=active" })).toBe("/produtos?status=active");
  });

  it("retorno inválido cai no Supply News", () => {
    expect(landingFor({ next: "https://evil.example" })).toBe(STAFF_LANDING);
    expect(landingFor({ next: "/dashboard" })).toBe(STAFF_LANDING);
  });
});

describe("rota de retorno segura", () => {
  it("só caminho local", () => {
    expect(safeReturnPath("/compras/pedidos?status=active")).toBe("/compras/pedidos?status=active");
    for (const bad of ["https://evil.example", "//evil.example", "/\\evil.example", "javascript:alert(1)", "/x:y", "pedidos", "", null, undefined, "/a\nb"]) {
      expect(safeReturnPath(bad as string)).toBeNull();
    }
    expect(safeReturnPath("/" + "a".repeat(600))).toBeNull();
  });

  it("nunca volta ao login, à conta nem à Home", () => {
    for (const p of ["/", "/dashboard", "/login", "/auth/destino", "/auth/callback?code=1", "/trocar-senha", "/recuperar-senha", "/recuperar-senha/nova-senha", "/api/x"]) {
      expect(safeReturnPath(p)).toBeNull();
    }
  });

  it("guarda só a rota e os parâmetros de lista fechada (mesma lista das abas)", () => {
    expect(safeReturnPath("/produtos?status=active&q=Parafuso&ordem=-nome")).toBe("/produtos?status=active&ordem=-nome");
    // Valor com espaço ou acento numa chave permitida também sai.
    expect(safeReturnPath("/compras/pedidos?status=Em%20aberto")).toBe("/compras/pedidos");
    expect(loginPathFor("/fornecedores?q=12.345.678%2F0001-90")).toBe("/login?next=%2Ffornecedores");
    expect(postLoginHref("/produtos?busca=x")).toBe("/auth/destino?next=%2Fprodutos");
  });

  it("login a partir de uma tela guarda a tela; a Home não", () => {
    expect(loginPathFor("/produtos?status=active")).toBe("/login?next=%2Fprodutos%3Fstatus%3Dactive");
    expect(loginPathFor("/dashboard")).toBe("/login");
    expect(loginPathFor(null)).toBe("/login");
  });

  it("o formulário manda ao destino com o retorno", () => {
    expect(postLoginHref(null)).toBe(POST_LOGIN_PATH);
    expect(postLoginHref("/compras/pedidos")).toBe("/auth/destino?next=%2Fcompras%2Fpedidos");
    expect(postLoginHref("https://evil.example")).toBe(POST_LOGIN_PATH);
  });
});
