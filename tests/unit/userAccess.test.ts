import { describe, expect, it } from "vitest";
import { accessChangeError, temporaryPassword, validateUser } from "@/lib/users/userAccess";

describe("cadastro de usuário", () => {
  it("normaliza nome e e-mail", () => {
    expect(validateUser({ name: "  Ana   Souza ", email: " Ana@Empresa.COM ", role: "REQUESTER" })).toEqual({
      ok: true, data: { name: "Ana Souza", email: "ana@empresa.com", role: "REQUESTER", active: true },
    });
  });

  it("recusa nome curto, e-mail inválido e papel desconhecido", () => {
    const result = validateUser({ name: "Al", email: "ana@", role: "HR" });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(Object.keys(result.errors).sort()).toEqual(["email", "name", "role"]);
  });
});

describe("travas de acesso", () => {
  const admin = { role: "ADMIN", active: true };
  const base = { actorId: "eu", targetId: "outro", current: admin, next: admin, activeAdmins: 2 };

  it("não desativa a si mesmo nem tira o próprio papel de administrador", () => {
    expect(accessChangeError({ ...base, targetId: "eu", next: { role: "ADMIN", active: false } })).toMatch(/próprio acesso/);
    expect(accessChangeError({ ...base, targetId: "eu", next: { role: "BUYER", active: true } })).toMatch(/próprio papel/);
  });

  it("o último administrador ativo continua sendo", () => {
    expect(accessChangeError({ ...base, activeAdmins: 1, next: { role: "BUYER", active: true } })).toMatch(/ao menos um administrador/);
    expect(accessChangeError({ ...base, activeAdmins: 1, next: { role: "ADMIN", active: false } })).toMatch(/ao menos um administrador/);
  });

  it("com outro administrador, pode mudar o papel ou desativar", () => {
    expect(accessChangeError({ ...base, next: { role: "BUYER", active: true } })).toBeNull();
    expect(accessChangeError({ ...base, current: { role: "BUYER", active: true }, next: { role: "BUYER", active: false }, activeAdmins: 1 })).toBeNull();
  });
});

describe("senha temporária", () => {
  it("tem prefixo, 15 caracteres e só letras e números sem ambíguos", () => {
    const password = temporaryPassword(new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 255]));
    expect(password).toHaveLength(15);
    expect(password.startsWith("Sp-")).toBe(true);
    expect(password.slice(3)).toMatch(/^[A-HJ-NP-Za-km-z2-9]{12}$/);
  });
});
