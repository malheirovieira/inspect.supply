import { describe, expect, it, vi } from "vitest";
import { createNotification, notificationsForViewer, type Receipt, type StoredNotification } from "@/lib/notifications";

const at = new Date("2026-10-06T12:00:00Z");
const n = (id: string, userId: string | null = null): StoredNotification => ({ id, userId, title: id, message: id, link: null, createdAt: at });

describe("notificações por pessoa", () => {
  const all = [n("candidatura"), n("atestado"), n("admissao-para-A", "rh-a")];

  it("RH A marca como lida; RH B continua vendo como NÃO lida", () => {
    const receipts: Receipt[] = [{ notificationId: "candidatura", userId: "rh-a", readAt: at, dismissedAt: null }];
    const a = notificationsForViewer(all, receipts, "rh-a");
    const b = notificationsForViewer(all, receipts, "rh-b");
    expect(a.items.find((i) => i.id === "candidatura")?.read).toBe(true);
    expect(b.items.find((i) => i.id === "candidatura")?.read).toBe(false);
    expect(a.unreadCount).toBe(2);
    expect(b.unreadCount).toBe(2);
  });

  it("\"Limpar\" some só pra quem limpou", () => {
    const receipts: Receipt[] = [{ notificationId: "atestado", userId: "rh-a", readAt: null, dismissedAt: at }];
    expect(notificationsForViewer(all, receipts, "rh-a").items.map((i) => i.id)).not.toContain("atestado");
    expect(notificationsForViewer(all, receipts, "rh-b").items.map((i) => i.id)).toContain("atestado");
  });

  it("aviso endereçado a uma pessoa: só ela vê", () => {
    expect(notificationsForViewer(all, [], "rh-a").items.map((i) => i.id)).toContain("admissao-para-A");
    expect(notificationsForViewer(all, [], "rh-b").items.map((i) => i.id)).not.toContain("admissao-para-A");
  });

  it("tipo fora da lista única é recusado", async () => {
    const db = { notification: { create: vi.fn(async () => ({})) } };
    await expect(createNotification(db, { companyId: "c", type: "QUALQUER" as never, title: "t", message: "m" })).rejects.toThrow(/desconhecido/);
    await createNotification(db, { companyId: "c", type: "ONBOARDING_SUBMITTED", title: "t", message: "m", userId: "rh-a" });
    expect(db.notification.create).toHaveBeenCalledWith({ data: expect.objectContaining({ type: "ONBOARDING_SUBMITTED", userId: "rh-a" }) });
  });
});
