"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/session";
import { validateProduct, type ProductField } from "@/lib/requisicoes/setup";
import { canManageCatalog } from "@/services/requisicoesSetup";
import type { SaveResult } from "@/app/(dashboard)/configuracoes/estrutura-actions";

// Catálogo de produtos do grupo. Quem grava: o administrador ou quem compra em
// alguma empresa (canManageCatalog). Conta sempre da sessão.
export async function saveProduct(input: { id?: string; values: Record<string, unknown> }): Promise<SaveResult<ProductField>> {
  const session = await requireSession();
  if (!(await canManageCatalog(session))) return { ok: false, errors: {}, message: "Você não tem permissão para cadastrar produtos." };
  const result = validateProduct(input.values ?? {});
  if (!result.ok) return { ok: false, errors: result.errors };
  const { businessUnitIds, referencePriceCents, ...rest } = result.data;
  const units = await prisma.businessUnit.count({ where: { companyId: session.companyId, id: { in: businessUnitIds } } });
  if (units !== businessUnitIds.length) return { ok: false, errors: { businessUnits: "Empresa inválida." } };
  const data = { ...rest, referencePriceCents: referencePriceCents == null ? null : BigInt(referencePriceCents) };

  try {
    const id = await prisma.$transaction(async (tx) => {
      let productId = input.id;
      if (productId) {
        const updated = await tx.product.updateMany({ where: { id: productId, companyId: session.companyId }, data: { ...data, updatedAt: new Date() } });
        if (updated.count === 0) throw new Error("not-found");
      } else {
        productId = (await tx.product.create({ data: { ...data, companyId: session.companyId, createdById: session.userId }, select: { id: true } })).id;
      }
      await tx.productBusinessUnit.deleteMany({ where: { productId, companyId: session.companyId } });
      await tx.productBusinessUnit.createMany({ data: businessUnitIds.map((businessUnitId) => ({ productId: productId!, businessUnitId, companyId: session.companyId })) });
      return productId;
    });
    revalidatePath("/estoque/produtos");
    return { ok: true, id };
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return { ok: false, errors: { code: "Já existe um produto com este código." } };
    if (error instanceof Error && error.message === "not-found") return { ok: false, errors: {}, message: "Produto não encontrado." };
    return { ok: false, errors: {}, message: "Não foi possível salvar. Tente novamente." };
  }
}
