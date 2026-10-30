import { describe, expect, it } from "vitest";
import {
  avatarPathFromUrl,
  effectiveName,
  forbiddenProfileFields,
  initialsOf,
  parseDisplayName,
} from "@/lib/profile/userProfile";

describe("effectiveName", () => {
  it("usa o nome de exibição quando preenchido", () => {
    expect(effectiveName("Gabriel Malheiro Vieira", "Gabi")).toBe("Gabi");
  });
  it("cai no nome legal quando o de exibição está vazio ou só com espaços", () => {
    expect(effectiveName("Gabriel Malheiro", null)).toBe("Gabriel Malheiro");
    expect(effectiveName("Gabriel Malheiro", "   ")).toBe("Gabriel Malheiro");
  });
});

describe("initialsOf", () => {
  it("pega as iniciais das duas primeiras palavras", () => {
    expect(initialsOf("gabriel malheiro vieira")).toBe("GM");
    expect(initialsOf("Ana")).toBe("A");
  });
});

describe("parseDisplayName", () => {
  it("vazio vira null (volta ao nome legal)", () => {
    expect(parseDisplayName("  ")).toEqual({ ok: true, value: null });
  });
  it("normaliza espaços", () => {
    expect(parseDisplayName("  Gabi   M. ")).toEqual({ ok: true, value: "Gabi M." });
  });
  it("recusa texto longo demais", () => {
    expect(parseDisplayName("x".repeat(81)).ok).toBe(false);
  });
});

describe("forbiddenProfileFields", () => {
  it("aceita só os campos editáveis do perfil", () => {
    expect(forbiddenProfileFields(["displayName", "avatar", "removeAvatar"])).toEqual([]);
  });
  it("aponta campos somente leitura enviados na requisição", () => {
    expect(forbiddenProfileFields(["displayName", "role", "email", "name"])).toEqual(["role", "email", "name"]);
  });
  it("ignora chaves internas do Next", () => {
    expect(forbiddenProfileFields(["$ACTION_ID_abc", "displayName"])).toEqual([]);
  });
});

describe("avatarPathFromUrl", () => {
  it("extrai o caminho do objeto no bucket", () => {
    expect(avatarPathFromUrl("https://x.supabase.co/storage/v1/object/public/user-avatars/u1/avatar-1.png")).toBe("u1/avatar-1.png");
  });
  it("devolve null para URL de outro bucket ou vazia", () => {
    expect(avatarPathFromUrl("https://x.supabase.co/storage/v1/object/public/company-logos/c/logo.png")).toBeNull();
    expect(avatarPathFromUrl(null)).toBeNull();
  });
});
