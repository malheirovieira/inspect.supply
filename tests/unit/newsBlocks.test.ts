import { describe, expect, it } from "vitest";
import { longDay, sparklinePoints } from "@/lib/novidades/newsBlocks";

describe("blocos do Supply News", () => {
  it("minigráfico: do menor (embaixo) ao maior (em cima), de ponta a ponta", () => {
    expect(sparklinePoints([1, 3])).toBe("0,30 96,2");
  });

  it("minigráfico com série constante ou vazia não quebra", () => {
    expect(sparklinePoints([5, 5])).toBe("0,30 96,30");
    expect(sparklinePoints([])).toBe("");
  });

  it("dia por extenso para leitores de tela", () => {
    expect(longDay("2026-10-30")).toBe("sexta-feira, 30 de outubro");
  });
});
