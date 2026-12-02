import type { Metadata } from "next";
import { Suspense } from "react";
import { requireRole } from "@/lib/session";
import { SuppliersList } from "@/components/fornecedores/SuppliersList";

export const metadata: Metadata = { title: "Fornecedores - Supply" };

export default async function FornecedoresPage() {
  await requireRole(["ADMIN", "BUYER"]);
  return (
    <Suspense>
      <SuppliersList />
    </Suspense>
  );
}
