import { describe, expect, it } from "vitest";
import {
  parseBusinessHours,
  parseSegment,
  sniffImageType,
  validateLogoFile,
} from "@/lib/onboarding/companyProfile";

describe("parseSegment", () => {
  it("aceita um valor da lista e ignora o texto livre", () => {
    expect(parseSegment("TECNOLOGIA", "qualquer")).toEqual({ ok: true, segment: "TECNOLOGIA", other: null });
  });
  it("rejeita valor fora da lista", () => {
    expect(parseSegment("BANCO", "").ok).toBe(false);
  });
  it("OUTRO exige descrição", () => {
    expect(parseSegment("OUTRO", "  ").ok).toBe(false);
    expect(parseSegment("OUTRO", " Mineração ")).toEqual({ ok: true, segment: "OUTRO", other: "Mineração" });
  });
});

describe("parseBusinessHours", () => {
  it("vazio vira null", () => {
    expect(parseBusinessHours("   ")).toEqual({ ok: true, value: null });
  });
  it("aceita texto livre curto", () => {
    expect(parseBusinessHours(" Seg-Sex, 7h-17h ")).toEqual({ ok: true, value: "Seg-Sex, 7h-17h" });
  });
  it("rejeita texto longo demais", () => {
    expect(parseBusinessHours("x".repeat(121)).ok).toBe(false);
  });
});

describe("validateLogoFile / sniffImageType", () => {
  it("aceita PNG/JPG/WebP até 2MB e rejeita SVG ou arquivo grande", () => {
    expect(validateLogoFile({ type: "image/png", size: 1000 })).toBeNull();
    expect(validateLogoFile({ type: "image/svg+xml", size: 1000 })).not.toBeNull();
    expect(validateLogoFile({ type: "image/jpeg", size: 3 * 1024 * 1024 })).not.toBeNull();
  });
  it("reconhece a assinatura real dos bytes", () => {
    expect(sniffImageType(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe("image/png");
    expect(sniffImageType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(sniffImageType(new TextEncoder().encode("RIFF1234WEBPVP8 "))).toBe("image/webp");
    expect(sniffImageType(new TextEncoder().encode("<svg xmlns="))).toBeNull();
  });
});
