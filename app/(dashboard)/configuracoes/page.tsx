import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/session";
import { getCompany } from "@/services/company";
import { PageHeading } from "@/components/ui/redesign/PageHeading";
import { CompanyDataForm } from "@/components/configuracoes/CompanyDataForm";
import { PARAM_TABS } from "@/lib/config/settingsTabs";

export const metadata: Metadata = { title: "Parametrização - Supply" };

// Parametrização (só ADMIN). Fase 0: só Dados da empresa; as próximas abas
// (usuários, alçadas) entram em lib/config/settingsTabs.ts.
export default async function ConfiguracoesPage() {
  const session = await requireRole(["ADMIN"]);
  const company = await getCompany(session.companyId);
  if (!company) notFound();
  const tab = PARAM_TABS[0];
  return (
    <div className="fin-content">
      <PageHeading title={tab.label} subtitle={tab.description} />
      <CompanyDataForm
        initial={{
          name: company.name,
          legalName: company.legalName ?? "",
          cnpj: company.cnpj ?? "",
          contactEmail: company.contactEmail ?? "",
          contactPhone: company.contactPhone ?? "",
          addressZip: company.addressZip ?? "",
          addressStreet: company.addressStreet ?? "",
          addressNumber: company.addressNumber ?? "",
          addressCity: company.addressCity ?? "",
          addressState: company.addressState ?? "",
        }}
      />
    </div>
  );
}
