"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { todayIso } from "@/lib/agenda/calendar";
import { sniffImageType } from "@/lib/onboarding/companyProfile";
import { canRequestIn, isDirectorIn } from "@/lib/requisicoes/access";
import { MAX_DRAFTS, MIN_PRODUCT_SEARCH, PHOTO_BUCKET, requisitionTotal, validateItem, validateNotes, validatePhoto, type ItemField } from "@/lib/requisicoes/items";
import { canDelete, canEdit, decide, type Status } from "@/lib/requisicoes/lifecycle";
import { requisitionNumber } from "@/lib/requisicoes/number";
import { loadMembership, searchProductsFor, type ProductOption } from "@/services/requisicoes";
import { notifyRequisitionChange } from "@/services/requisicoesNotify";

// Compras › Requisições, lado do solicitante (fase B). Toda ação confere, no
// servidor: a sessão; a permissão (dono da requisição, pedir na empresa,
// criar no setor); e o status (lib/requisicoes/lifecycle.ts). Os UPDATEs
// repetem o status esperado no WHERE.

export type ActionResult<F extends string = string> =
  | { ok: true; id: string; message?: string }
  | { ok: false; errors?: Partial<Record<F, string>>; message?: string };

const PATH = "/compras/requisicoes";
const EDITABLE: Status[] = ["RASCUNHO", "DEVOLVIDA"];
const EXTENSION: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };
const fail = <F extends string>(message: string, errors?: Partial<Record<F, string>>): ActionResult<F> => ({ ok: false, message, errors });
const photos = () => createSupabaseAdminClient().storage.from(PHOTO_BUCKET);

// Requisição da conta que a pessoa pode editar agora (dono, em Rascunho ou Devolvida).
async function loadEditable(session: { companyId: string; userId: string }, id: unknown) {
  if (typeof id !== "string" || !id) return null;
  const req = await prisma.requisition.findFirst({ where: { id, companyId: session.companyId }, select: { id: true, status: true, requesterId: true, businessUnitId: true } });
  if (!req || !canEdit({ status: req.status as Status, requesterId: req.requesterId }, { userId: session.userId })) return null;
  return req;
}

// Total recalculado a partir dos itens gravados, na mesma transação.
async function refreshTotal(tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0], id: string, companyId: string) {
  const items = await tx.requisitionItem.findMany({ where: { requisitionId: id, companyId }, select: { quantityMilli: true, unitPriceCents: true } });
  const total = requisitionTotal(items.map((i) => ({ quantityMilli: Number(i.quantityMilli), unitPriceCents: Number(i.unitPriceCents) })));
  const updated = await tx.requisition.updateMany({ where: { id, companyId, status: { in: EDITABLE } }, data: { estimatedTotalCents: BigInt(total), updatedAt: new Date() } });
  if (updated.count === 0) throw new Error("locked");
}

// ---- Nova requisição (como "Nova requisição" do sistema antigo) ----

export async function createDraft(input: { businessUnitId: string; departmentId: string }): Promise<ActionResult<"businessUnit" | "department">> {
  const session = await requireSession();
  const [member, department] = await Promise.all([
    loadMembership(session.companyId, session.userId),
    prisma.department.findFirst({
      where: { id: String(input.departmentId ?? ""), companyId: session.companyId, active: true },
      select: { id: true, businessUnits: { select: { businessUnitId: true, businessUnit: { select: { active: true } } } } },
    }),
  ]);
  if (!department) return fail("Escolha o setor.", { department: "Escolha o setor." });
  const unitIds = department.businessUnits.filter((b) => b.businessUnit.active).map((b) => b.businessUnitId);
  if (!canRequestIn(member, String(input.businessUnitId ?? ""), department.id, unitIds)) {
    return fail("Você não pode abrir requisição nesta empresa e setor. Fale com o administrador.");
  }

  // Já há rascunho vazio desta empresa: reabre esse em vez de criar outro.
  const empty = await prisma.requisition.findFirst({
    where: { companyId: session.companyId, requesterId: session.userId, businessUnitId: input.businessUnitId, status: "RASCUNHO", items: { none: {} } },
    select: { id: true },
  });
  if (empty) return { ok: true, id: empty.id, message: "Você já tinha um rascunho vazio desta empresa: ele foi aberto." };

  const drafts = await prisma.requisition.count({ where: { companyId: session.companyId, requesterId: session.userId, status: "RASCUNHO" } });
  if (drafts >= MAX_DRAFTS) return fail(`Você já tem ${MAX_DRAFTS} rascunhos. Envie ou exclua um deles antes de criar outro.`);

  const created = await prisma.$transaction(async (tx) => {
    const req = await tx.requisition.create({
      data: { companyId: session.companyId, businessUnitId: input.businessUnitId, departmentId: department.id, requesterId: session.userId },
      select: { id: true },
    });
    await tx.requisitionEvent.create({ data: { requisitionId: req.id, companyId: session.companyId, actorId: session.userId, toStatus: "RASCUNHO", message: "Rascunho criado." } });
    return req;
  });
  revalidatePath(PATH);
  return { ok: true, id: created.id };
}

// ---- Observação geral ----

export async function saveNotes(input: { id: string; notes: string }): Promise<ActionResult<"notes">> {
  const session = await requireSession();
  const req = await loadEditable(session, input.id);
  if (!req) return fail("Esta requisição não pode mais ser editada.");
  const notes = validateNotes(input.notes);
  if (!notes.ok) return fail(notes.error, { notes: notes.error });
  const updated = await prisma.requisition.updateMany({ where: { id: req.id, companyId: session.companyId, requesterId: session.userId, status: { in: EDITABLE } }, data: { notes: notes.value, updatedAt: new Date() } });
  if (updated.count === 0) return fail("Esta requisição não pode mais ser editada.");
  revalidatePath(PATH);
  return { ok: true, id: req.id };
}

// ---- Itens ----

export async function searchProducts(input: { requisitionId: string; q: string }): Promise<ProductOption[]> {
  const session = await requireSession();
  const q = String(input.q ?? "").trim();
  if (q.length < MIN_PRODUCT_SEARCH || q.length > 80) return [];
  const req = await loadEditable(session, input.requisitionId);
  if (!req) return [];
  return searchProductsFor(session.companyId, req.businessUnitId, q);
}

// FormData: requisitionId, itemId (vazio = novo), productId, quantity,
// unitPrice, needDate, equipment, brandModel, useLocation, useDescription,
// photo (arquivo) e removePhoto ("1").
export async function saveItem(form: FormData): Promise<ActionResult<ItemField>> {
  const session = await requireSession();
  const req = await loadEditable(session, form.get("requisitionId"));
  if (!req) return fail("Esta requisição não pode mais ser editada.");
  const get = (key: string) => (typeof form.get(key) === "string" ? String(form.get(key)) : "");
  const itemId = get("itemId");

  const existing = itemId
    ? await prisma.requisitionItem.findFirst({ where: { id: itemId, requisitionId: req.id, companyId: session.companyId }, select: { id: true, productId: true, photoPath: true } })
    : null;
  if (itemId && !existing) return fail("Item não encontrado.");

  // Produto: ativo e liberado para a empresa. Mantido o mesmo produto de um
  // item já gravado, vale mesmo que tenha sido inativado depois.
  const productId = get("productId");
  const product = productId
    ? await prisma.product.findFirst({
        where: existing?.productId === productId
          ? { id: productId, companyId: session.companyId }
          : { id: productId, companyId: session.companyId, active: true, businessUnits: { some: { businessUnitId: req.businessUnitId } } },
        select: { id: true, code: true, description: true, unit: true },
      })
    : null;

  const values = Object.fromEntries(["productId", "quantity", "unitPrice", "needDate", "equipment", "brandModel", "useLocation", "useDescription"].map((k) => [k, get(k)]));
  const result = validateItem(values, { today: todayIso(), unit: product?.unit ?? null });
  if (!result.ok) return fail("Confira os campos destacados.", result.errors);

  // Foto: tipo e tamanho e, de verdade, a assinatura dos bytes.
  const photo = form.get("photo");
  let newPhotoPath: string | null = null;
  if (photo instanceof File && photo.size > 0) {
    const invalid = validatePhoto(photo);
    if (invalid) return fail(invalid, { photo: invalid });
    const bytes = new Uint8Array(await photo.arrayBuffer());
    const realType = sniffImageType(bytes);
    if (!realType) return fail("O arquivo não parece ser uma foto PNG, JPG ou WebP.", { photo: "O arquivo não parece ser uma foto PNG, JPG ou WebP." });
    newPhotoPath = `${session.companyId}/${req.id}/${randomUUID()}.${EXTENSION[realType]}`;
    const { error } = await photos().upload(newPhotoPath, bytes, { contentType: realType, upsert: false });
    if (error) return fail("Não foi possível enviar a foto. Tente novamente.", { photo: "Não foi possível enviar a foto." });
  }
  const removePhoto = get("removePhoto") === "1";
  const photoPath = newPhotoPath ?? (removePhoto ? null : existing?.photoPath ?? null);

  const d = result.data;
  const data = {
    productId: product!.id, productCode: product!.code, productDescription: product!.description, unit: product!.unit,
    quantityMilli: BigInt(d.quantityMilli), unitPriceCents: BigInt(d.unitPriceCents), needDate: new Date(`${d.needDate}T00:00:00Z`),
    equipment: d.equipment, brandModel: d.brandModel, useLocation: d.useLocation, useDescription: d.useDescription, photoPath,
  };
  try {
    const id = await prisma.$transaction(async (tx) => {
      let id = existing?.id;
      if (id) await tx.requisitionItem.update({ where: { id }, data: { ...data, updatedAt: new Date() } });
      else id = (await tx.requisitionItem.create({ data: { ...data, requisitionId: req.id, companyId: session.companyId }, select: { id: true } })).id;
      await refreshTotal(tx, req.id, session.companyId);
      return id;
    });
    // Foto trocada ou removida: apaga a antiga.
    if (existing?.photoPath && existing.photoPath !== photoPath) await photos().remove([existing.photoPath]).catch(() => {});
    revalidatePath(PATH);
    return { ok: true, id };
  } catch (error) {
    if (newPhotoPath) await photos().remove([newPhotoPath]).catch(() => {});
    if (error instanceof Error && error.message === "locked") return fail("Esta requisição não pode mais ser editada.");
    return fail("Não foi possível salvar o item. Tente novamente.");
  }
}

export async function removeItem(input: { requisitionId: string; itemId: string }): Promise<ActionResult> {
  const session = await requireSession();
  const req = await loadEditable(session, input.requisitionId);
  if (!req) return fail("Esta requisição não pode mais ser editada.");
  const item = await prisma.requisitionItem.findFirst({ where: { id: String(input.itemId ?? ""), requisitionId: req.id, companyId: session.companyId }, select: { id: true, photoPath: true } });
  if (!item) return fail("Item não encontrado.");
  try {
    await prisma.$transaction(async (tx) => {
      await tx.requisitionItem.delete({ where: { id: item.id } });
      await refreshTotal(tx, req.id, session.companyId);
    });
  } catch {
    return fail("Esta requisição não pode mais ser editada.");
  }
  if (item.photoPath) await photos().remove([item.photoPath]).catch(() => {});
  revalidatePath(PATH);
  return { ok: true, id: req.id };
}

// ---- Excluir rascunho (só o dono, só o Rascunho, que ainda não tem número) ----

export async function deleteDraft(input: { id: string }): Promise<ActionResult> {
  const session = await requireSession();
  const req = await prisma.requisition.findFirst({
    where: { id: String(input.id ?? ""), companyId: session.companyId },
    select: { id: true, status: true, requesterId: true, items: { select: { photoPath: true } } },
  });
  if (!req || !canDelete({ status: req.status as Status, requesterId: req.requesterId }, { userId: session.userId })) return fail("Só o seu rascunho pode ser excluído.");
  const deleted = await prisma.requisition.deleteMany({ where: { id: req.id, companyId: session.companyId, requesterId: session.userId, status: "RASCUNHO" } });
  if (deleted.count === 0) return fail("Só o seu rascunho pode ser excluído.");
  const paths = req.items.map((i) => i.photoPath).filter((p): p is string => Boolean(p));
  if (paths.length > 0) await photos().remove(paths).catch(() => {});
  revalidatePath(PATH);
  return { ok: true, id: req.id };
}

// ---- Enviar ----

export async function sendRequisition(input: { id: string }): Promise<ActionResult> {
  const session = await requireSession();
  const req = await prisma.requisition.findFirst({
    where: { id: String(input.id ?? ""), companyId: session.companyId },
    select: {
      id: true, status: true, stage: true, requesterId: true, number: true, businessUnitId: true, departmentId: true, estimatedTotalCents: true, approvedTotalCents: true,
      businessUnit: { select: { prefix: true, active: true, buyerLimitCents: true, managerLimitCents: true } },
      department: { select: { active: true, businessUnits: { select: { businessUnitId: true } } } },
      _count: { select: { items: true } },
    },
  });
  if (!req) return fail("Requisição não encontrada.");

  const [member, managers] = await Promise.all([
    loadMembership(session.companyId, session.userId),
    prisma.departmentMember.count({ where: { companyId: session.companyId, departmentId: req.departmentId, isManager: true, user: { active: true } } }),
  ]);
  const unitIds = req.department.businessUnits.map((b) => b.businessUnitId);
  const canCreate = req.businessUnit.active && req.department.active && canRequestIn(member, req.businessUnitId, req.departmentId, unitIds);
  // Gestor é do setor; Diretoria é da empresa (decisão de 04/12/2026).
  const inSector = member.departments.find((d) => d.departmentId === req.departmentId);
  const requesterRole = { isManager: inSector?.isManager ?? false, isDirector: isDirectorIn(member, req.businessUnitId) };
  const total = Number(req.estimatedTotalCents);

  const decision = decide(
    {
      status: req.status as Status, stage: null, requesterId: req.requesterId, requesterRole, sectorHasManager: managers > 0,
      itemCount: req._count.items, estimatedTotal: total, approvedTotal: null, anyReceived: false,
    },
    { userId: session.userId, canCreate, isManager: requesterRole.isManager, isDirector: requesterRole.isDirector, canBuy: false, canReceive: false },
    { type: "ENVIAR" },
    { today: todayIso(), limits: { buyer: Number(req.businessUnit.buyerLimitCents), manager: Number(req.businessUnit.managerLimitCents) } },
  );
  if (!decision.ok) return fail(decision.error);

  try {
    const number = await prisma.$transaction(async (tx) => {
      // Número só no primeiro envio; a Devolvida reenviada mantém o dela.
      let number = req.number;
      if (!number) {
        const year = Number(todayIso().slice(0, 4));
        const [{ last_number }] = await tx.$queryRaw<{ last_number: number }[]>`
          insert into public.requisition_counters (business_unit_id, company_id, year, last_number)
          values (${req.businessUnitId}::uuid, ${session.companyId}::uuid, ${year}, 1)
          on conflict (business_unit_id, year) do update set last_number = public.requisition_counters.last_number + 1
          returning last_number`;
        number = requisitionNumber(req.businessUnit.prefix, Number(last_number), year);
      }
      const updated = await tx.requisition.updateMany({
        where: { id: req.id, companyId: session.companyId, requesterId: session.userId, status: req.status },
        data: {
          number, status: decision.status, stage: decision.stage, submittedAt: new Date(), updatedAt: new Date(),
          requesterIsManager: requesterRole.isManager, requesterIsDirector: requesterRole.isDirector,
          // Na alçada do comprador não há etapa de aprovação: o estimado já vale como aprovado.
          approvedTotalCents: decision.status === "AGUARDANDO_COMPRA" ? BigInt(total) : null,
        },
      });
      if (updated.count === 0) throw new Error("changed");
      await tx.requisitionEvent.create({ data: { requisitionId: req.id, companyId: session.companyId, actorId: session.userId, fromStatus: req.status, toStatus: decision.status, message: decision.event } });
      await notifyRequisitionChange(tx, {
        companyId: session.companyId, requisitionId: req.id, number, businessUnitId: req.businessUnitId, departmentId: req.departmentId,
        requesterId: req.requesterId, actorId: session.userId, from: req.status as Status, to: decision.status, stage: decision.stage,
      });
      return number;
    });
    revalidatePath(PATH);
    const destination = decision.stage === "GESTOR" ? "para aprovação do gestor do setor" : decision.stage === "DIRETOR" ? "para aprovação da Diretoria" : "para Compras";
    return { ok: true, id: req.id, message: `Requisição ${number} enviada ${destination}.` };
  } catch (error) {
    if (error instanceof Error && error.message === "changed") return fail("A requisição mudou enquanto você enviava. Abra de novo e confira.");
    return fail("Não foi possível enviar. Tente novamente.");
  }
}
