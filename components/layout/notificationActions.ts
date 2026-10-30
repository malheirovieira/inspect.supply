"use server";

import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/session";
import { notificationsForViewer } from "@/lib/notifications";

export type NotificationDTO = {
  id: string;
  title: string;
  message: string;
  link: string | null;
  read: boolean;
  createdAt: string;
};

// Cada pessoa vê os avisos da empresa (userId nulo) e os endereçados a ela.
// "Lida" e "Limpar" valem só para quem clicou (notification_receipts).
async function viewer(): Promise<{ companyId: string; userId: string; broadcast: boolean } | null> {
  const session = await requireSession();
  if (!session.companyId) return null;
  return { companyId: session.companyId, userId: session.userId, broadcast: true };
}

// As da empresa toda + as endereçadas a quem está vendo.
function visibleTo(v: { companyId: string; userId: string; broadcast: boolean }) {
  return { companyId: v.companyId, OR: v.broadcast ? [{ userId: null }, { userId: v.userId }] : [{ userId: v.userId }] };
}

export async function listNotifications(): Promise<{ items: NotificationDTO[]; unreadCount: number }> {
  const v = await viewer();
  if (!v) return { items: [], unreadCount: 0 };

  const notifications = await prisma.notification.findMany({
    where: { ...visibleTo(v), NOT: { receipts: { some: { userId: v.userId, dismissedAt: { not: null } } } } },
    orderBy: { createdAt: "desc" },
    take: 20,
    select: { id: true, userId: true, title: true, message: true, link: true, createdAt: true },
  });
  const receipts = await prisma.notificationReceipt.findMany({
    where: { userId: v.userId, notificationId: { in: notifications.map((n) => n.id) } },
  });
  const unreadTotal = await prisma.notification.count({
    where: { ...visibleTo(v), NOT: { receipts: { some: { userId: v.userId, OR: [{ readAt: { not: null } }, { dismissedAt: { not: null } }] } } } },
  });

  const { items } = notificationsForViewer(notifications, receipts, v.userId);
  return {
    items: items.map((n) => ({ ...n, createdAt: n.createdAt.toISOString() })),
    unreadCount: unreadTotal,
  };
}

async function stampReceipts(v: { companyId: string; userId: string }, ids: string[], field: "readAt" | "dismissedAt") {
  if (ids.length === 0) return;
  const now = new Date();
  await prisma.$transaction([
    prisma.notificationReceipt.createMany({
      data: ids.map((notificationId) => ({ notificationId, userId: v.userId })),
      skipDuplicates: true,
    }),
    prisma.notificationReceipt.updateMany({
      where: { userId: v.userId, notificationId: { in: ids }, [field]: null },
      data: { [field]: now },
    }),
  ]);
}

export async function markNotificationRead(id: string): Promise<void> {
  const v = await viewer();
  if (!v) return;
  const visible = await prisma.notification.findFirst({ where: { id, ...visibleTo(v) }, select: { id: true } });
  if (visible) await stampReceipts(v, [visible.id], "readAt");
}

export async function markAllNotificationsRead(): Promise<void> {
  const v = await viewer();
  if (!v) return;
  const all = await prisma.notification.findMany({ where: visibleTo(v), select: { id: true } });
  await stampReceipts(v, all.map((n) => n.id), "readAt");
}

// "Limpar": some só pra quem clicou (os outros ADMIN/RH continuam vendo).
export async function clearNotifications(): Promise<void> {
  const v = await viewer();
  if (!v) return;
  const all = await prisma.notification.findMany({ where: visibleTo(v), select: { id: true } });
  await stampReceipts(v, all.map((n) => n.id), "dismissedAt");
}
