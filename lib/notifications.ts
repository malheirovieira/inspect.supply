// Notificações do sino (migration 0053) — base genérica, reaproveitável.
// Destinatário: `userId` vazio = todos os ADMIN/RH da empresa; preenchido =
// só essa pessoa. "Lida" e "Limpar" são POR PESSOA (notification_receipts) —
// antes eram da empresa inteira (um RH marcava como lida pra todos e o
// "Limpar" apagava de todo mundo).
// Sem "server-only": as regras puras abaixo são testadas em tests/unit.

// Lista ÚNICA de tipos válidos. Tipo novo: acrescente aqui.
export const NOTIFICATION_TYPES = [
  "COMPANY_POST_PUBLISHED",
  "COMPANY_ANNOUNCEMENT_PUBLISHED",
  "LABOR_DOCUMENT_PUBLISHED",
  "LABOR_DOCUMENT_MESSAGE",
  "CANDIDATE_APPLIED", // nova candidatura pelo link público da vaga
  "MEDICAL_CERTIFICATE_SUBMITTED", // atestado enviado pelo colaborador no link pessoal
  "ONBOARDING_SUBMITTED", // colaborador concluiu a parte dele na admissão
  "CANDIDATE_HIRED", // candidato entrou em "Contratado" sem admissão ainda — admissão pendente
  "PROFILE_CHANGE_REQUESTED", // colaborador pediu para alterar os próprios dados (o DP aprova)
  "PROFILE_CHANGE_DECIDED", // aviso pessoal ao colaborador: o DP aprovou ou recusou o pedido
  "REQUISITION_STATUS", // requisição mudou de situação (lib/requisicoes/notify.ts)
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export type NotificationInput = {
  companyId: string;
  type: NotificationType;
  title: string;
  message: string;
  link?: string | null;
  // Vazio = todos os ADMIN/RH da empresa.
  userId?: string | null;
};

// Mínimo do Prisma que a criação usa (aceita o client ou um `tx`).
type NotificationWriter = {
  notification: { create(args: { data: Record<string, unknown> }): Promise<unknown> };
};

export function assertNotificationType(type: string): asserts type is NotificationType {
  if (!(NOTIFICATION_TYPES as readonly string[]).includes(type)) {
    throw new Error(`Tipo de notificação desconhecido: ${type}`);
  }
}

// Único jeito de criar notificação no app. Regra pra quem chama: nada de
// dado sensível (CID, datas de atestado, documentos) no título/mensagem.
export async function createNotification(db: NotificationWriter, input: NotificationInput): Promise<void> {
  assertNotificationType(input.type);
  await db.notification.create({
    data: {
      companyId: input.companyId,
      type: input.type,
      title: input.title,
      message: input.message,
      link: input.link ?? null,
      userId: input.userId ?? null,
    },
  });
}

// Fan-out pessoal: inclui colaboradores sem ampliar os broadcasts privativos do RH.
export async function notifyCompanyUsers(
  db: {
    user: { findMany(args: { where: { companyId: string; active: boolean; lockedAt: null; role: { in: ("ADMIN" | "HR" | "EMPLOYEE")[] } }; select: { id: true } }): Promise<{ id: string }[]> };
    notification: { createMany(args: { data: (NotificationInput & { userId: string })[] }): Promise<unknown> };
  },
  input: Omit<NotificationInput, "userId">,
): Promise<void> {
  assertNotificationType(input.type);
  const users = await db.user.findMany({
    where: { companyId: input.companyId, active: true, lockedAt: null, role: { in: ["ADMIN", "HR", "EMPLOYEE"] } },
    select: { id: true },
  });
  if (users.length) await db.notification.createMany({ data: users.map(({ id }) => ({ ...input, userId: id })) });
}

// ---- Visão de uma pessoa (regra pura) ----
export type StoredNotification = {
  id: string;
  userId: string | null;
  title: string;
  message: string;
  link: string | null;
  createdAt: Date;
};
export type Receipt = { notificationId: string; userId: string; readAt: Date | null; dismissedAt: Date | null };
export type NotificationView = Omit<StoredNotification, "userId"> & { read: boolean };

// O que `viewerId` vê: as da empresa toda + as endereçadas a ele, menos as
// que ELE dispensou ("Limpar"); "lida" vem só do recibo DELE.
export function notificationsForViewer(
  notifications: StoredNotification[],
  receipts: Receipt[],
  viewerId: string
): { items: NotificationView[]; unreadCount: number } {
  const mine = new Map(receipts.filter((r) => r.userId === viewerId).map((r) => [r.notificationId, r]));
  const items = notifications
    .filter((n) => n.userId === null || n.userId === viewerId)
    .filter((n) => !mine.get(n.id)?.dismissedAt)
    .map(({ userId: _target, ...n }) => ({ ...n, read: Boolean(mine.get(n.id)?.readAt) }));
  return { items, unreadCount: items.filter((n) => !n.read).length };
}
