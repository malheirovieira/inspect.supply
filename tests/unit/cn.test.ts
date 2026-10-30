import { describe, expect, it } from "vitest";
import { cn } from "@/lib/utils";

// Tokens de card (D7, docs/DESIGN_SYSTEM.md): rounded-card/shadow-card
// precisam SUBSTITUIR o raio/sombra da base de um componente, não somar.
describe("cn com tokens de card", () => {
  it("rounded-card e shadow-card substituem raio e sombra anteriores", () => {
    expect(cn("rounded-lg shadow-sm p-4", "rounded-card shadow-card")).toBe("p-4 rounded-card shadow-card");
  });
  it("e podem ser substituídos depois", () => {
    expect(cn("rounded-card", "rounded-full")).toBe("rounded-full");
    expect(cn("shadow-card", "shadow-lg")).toBe("shadow-lg");
  });
});
