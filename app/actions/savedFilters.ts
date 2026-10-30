"use server";

import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/session";
import { isSavedFilterScreen, MAX_SAVED_PER_SCREEN, normalizeSavedName, sanitizeSavedParams } from "@/lib/list/savedFilters";

// Filtros salvos das listas (modal do funil, migration 0071). Empresa e
// usuário vêm só da sessão; cada um vê e mexe só nos próprios filtros.

export type SavedFilter = { id: string; name: string; params: string };
type Result<T> = { ok: true; data: T } | { error: string };

const UNAVAILABLE = "Os filtros salvos ainda não estão disponíveis.";

async function owner() {
  const session = await requireSession();
  if (!session.companyId) throw new Error("sem empresa");
  return { companyId: session.companyId, userId: session.userId };
}

export async function listSavedFilters(screen: string): Promise<Result<SavedFilter[]>> {
  if (!isSavedFilterScreen(screen)) return { error: "Tela inválida." };
  const { companyId, userId } = await owner();
  try {
    const rows = await prisma.savedListFilter.findMany({
      where: { companyId, userId, screen },
      orderBy: { name: "asc" },
      select: { id: true, name: true, params: true },
    });
    return { ok: true, data: rows };
  } catch {
    return { error: UNAVAILABLE }; // migration 0071 ainda não aplicada
  }
}

// Mesmo nome na mesma tela = substitui.
export async function saveFilter(screen: string, rawName: string, rawParams: string): Promise<Result<SavedFilter>> {
  const name = normalizeSavedName(rawName);
  if (!name) return { error: "Dê um nome de até 60 caracteres ao filtro." };
  const params = sanitizeSavedParams(screen, rawParams);
  if (params === null) return { error: "Este filtro não pode ser salvo." };
  if (!params) return { error: "Escolha algum filtro antes de salvar." };
  const { companyId, userId } = await owner();
  try {
    const existing = await prisma.savedListFilter.findFirst({ where: { companyId, userId, screen, name }, select: { id: true } });
    if (!existing && (await prisma.savedListFilter.count({ where: { companyId, userId, screen } })) >= MAX_SAVED_PER_SCREEN) {
      return { error: `Limite de ${MAX_SAVED_PER_SCREEN} filtros salvos nesta tela. Exclua algum para salvar outro.` };
    }
    const row = existing
      ? await prisma.savedListFilter.update({ where: { id: existing.id }, data: { params, updatedAt: new Date() }, select: { id: true, name: true, params: true } })
      : await prisma.savedListFilter.create({ data: { companyId, userId, screen, name, params }, select: { id: true, name: true, params: true } });
    return { ok: true, data: row };
  } catch {
    return { error: UNAVAILABLE };
  }
}

export async function deleteSavedFilter(id: string): Promise<Result<null>> {
  const { companyId, userId } = await owner();
  try {
    await prisma.savedListFilter.deleteMany({ where: { id, companyId, userId } });
    return { ok: true, data: null };
  } catch {
    return { error: UNAVAILABLE };
  }
}
