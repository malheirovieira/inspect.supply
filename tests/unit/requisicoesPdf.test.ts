import { describe, expect, it } from "vitest";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { approvalsFromEvents, buildRequisitionPdf, pdfSafe, type PdfRequisition } from "@/lib/requisicoes/pdf";

const item = { productCode: "PRD-001", productDescription: "Parafuso sextavado M8 × 30", unit: "UN", quantityMilli: 200_000, unitPriceCents: 129, purchaseUnitPriceCents: 118, needDate: "2026-11-12", brandModel: "Ciser ou similar", useLocation: "Galpão 2" };
const base: PdfRequisition = {
  companyName: "Grupo Exemplo", unitName: "Engebag", number: "ENG-0004/26", status: "COMPRADA", stage: null,
  requesterName: "João Conceição", departmentName: "Manutenção", submittedAt: "2026-11-02T11:00:00Z", notes: "Entregar na portaria 2 — falar com o almoxarifado.",
  estimatedTotalCents: 25_800, approvedTotalCents: 25_800, purchaseTotalCents: 23_600, purchaseDate: "2026-11-03", forecastDate: "2026-11-10",
  items: [item], approvals: [{ role: "Gestor", name: "Gil Ramos", at: "2026-11-02T15:00:00Z" }],
};

describe("PDF da requisição", () => {
  it("gera um PDF válido de uma página, com título", async () => {
    const bytes = await buildRequisitionPdf(base);
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe("%PDF-");
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(1);
    expect(doc.getTitle()).toBe("Requisição ENG-0004/26");
  });

  it("muitos itens quebram em mais páginas", async () => {
    const bytes = await buildRequisitionPdf({ ...base, items: Array.from({ length: 60 }, () => item) });
    expect((await PDFDocument.load(bytes)).getPageCount()).toBeGreaterThan(1);
  });

  it("assinaturas: só as aprovações depois da última devolução", () => {
    const e = (fromStatus: string | null, toStatus: string, message: string, actorName = "Gil Ramos", createdAt = "2026-11-02T10:00:00Z") => ({ fromStatus, toStatus, message, actorName, createdAt });
    const events = [
      e("RASCUNHO", "EM_APROVACAO", "Enviada para o gestor."),
      e("EM_APROVACAO", "AGUARDANDO_COMPRA", "Aprovada pelo gestor."),
      e("AGUARDANDO_COMPRA", "DEVOLVIDA", "Devolvida por Compras. Motivo: x"),
      e("DEVOLVIDA", "EM_APROVACAO", "Enviada para o diretor."),
      e("EM_APROVACAO", "AGUARDANDO_COMPRA", "Aprovada pelo diretor.", "Dora Lima", "2026-11-04T10:00:00Z"),
    ];
    expect(approvalsFromEvents(events)).toEqual([{ role: "Diretor", name: "Dora Lima", at: "2026-11-04T10:00:00Z" }]);
    expect(approvalsFromEvents(events.slice(0, 2))).toEqual([{ role: "Gestor", name: "Gil Ramos", at: "2026-11-02T10:00:00Z" }]);
  });

  it("assinaturas das duas etapas: gestor do setor e Diretoria", () => {
    const e = (fromStatus: string | null, toStatus: string, message: string, actorName: string, createdAt: string) => ({ fromStatus, toStatus, message, actorName, createdAt });
    const events = [
      e("RASCUNHO", "EM_APROVACAO", "Enviada para aprovação do gestor do setor. Total estimado: R$ 2.000,00.", "Ana Souza", "2026-12-01T10:00:00Z"),
      e("EM_APROVACAO", "EM_APROVACAO", "Aprovada pelo gestor do setor. Segue para aprovação da Diretoria.", "Gil Ramos", "2026-12-02T10:00:00Z"),
      e("EM_APROVACAO", "AGUARDANDO_COMPRA", "Aprovada pela Diretoria. Liberada para Compras.", "Dora Lima", "2026-12-03T10:00:00Z"),
    ];
    expect(approvalsFromEvents(events)).toEqual([
      { role: "Gestor", name: "Gil Ramos", at: "2026-12-02T10:00:00Z" },
      { role: "Diretor", name: "Dora Lima", at: "2026-12-03T10:00:00Z" },
    ]);
  });

  it("caractere que a fonte padrão não desenha vira ?", async () => {
    const font = await (await PDFDocument.create()).embedFont(StandardFonts.Helvetica);
    expect(pdfSafe("Ação · ção — ok ✓ 漢", font)).toBe("Ação · ção — ok ? ?");
    expect(pdfSafe("linha\nquebrada", font)).toBe("linha quebrada");
  });
});
