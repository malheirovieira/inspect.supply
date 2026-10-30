"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/session";
import { COMPANY_DATA_FIELDS, validateCompanyData, type CompanyDataField } from "@/lib/company/companyData";

export type CompanyDataResult = { ok: true } | { ok: false; errors: Partial<Record<CompanyDataField, string>>; message?: string };

// Salva Dados da empresa. A empresa é SEMPRE a da sessão; o formulário só
// manda os campos da lista (qualquer outro é ignorado).
export async function updateCompanyData(formData: FormData): Promise<CompanyDataResult> {
  const session = await requireRole(["ADMIN"]);
  const input = Object.fromEntries(COMPANY_DATA_FIELDS.map((key) => [key, formData.get(key) ?? ""]));
  const result = validateCompanyData(input);
  if (!result.ok) return { ok: false, errors: result.errors };
  try {
    await prisma.company.update({ where: { id: session.companyId }, data: { ...result.data, updatedAt: new Date() } });
  } catch {
    return { ok: false, errors: {}, message: "Não foi possível salvar. Tente novamente." };
  }
  revalidatePath("/", "layout");
  return { ok: true };
}
