import { SUPPLIER_FORM, type SupplierField } from "@/lib/content/supplyContent";

// Contagens do cadastro em etapas. Puro — testado em tests/unit/supplierWizard.test.ts.

export function allFields(): SupplierField[] {
  return [...SUPPLIER_FORM.steps.flatMap((step) => step.groups.flatMap((group) => [...group.fields])), ...SUPPLIER_FORM.moreDetails.fields];
}

// Total do rodapé: o que cada etapa promete, mesmo as ainda sem campos.
export const requiredTotal = () => SUPPLIER_FORM.steps.reduce((sum, step) => sum + step.required, 0);

export const filledRequired = (values: Record<string, string>) => allFields().filter((field) => field.required && values[field.id]?.trim()).length;
