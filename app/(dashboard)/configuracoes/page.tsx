import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/session";
import { getCompany } from "@/services/company";
import { listBusinessUnits, listDepartments, listSetupUsers, listUsers } from "@/services/requisicoesSetup";
import { UsersPanel } from "@/components/configuracoes/UsersPanel";
import { PageHeading } from "@/components/ui/redesign/PageHeading";
import { TabsUnderline } from "@/components/ui/TabsUnderline";
import { CompanyDataForm } from "@/components/configuracoes/CompanyDataForm";
import { BusinessUnitsPanel } from "@/components/requisicoes/setup/BusinessUnitsPanel";
import { DepartmentsPanel } from "@/components/requisicoes/setup/DepartmentsPanel";
import { PARAM_TABS, parseSettingsTab, settingsHref } from "@/lib/config/settingsTabs";

export const metadata: Metadata = { title: "Parametrização - Supply" };

// Parametrização (só ADMIN): Dados da empresa, Usuários e acesso, Empresas do
// grupo (com as alçadas) e Setores e permissões. Abas em lib/config/settingsTabs.ts.
export default async function ConfiguracoesPage({ searchParams }: { searchParams: { aba?: string } }) {
  const session = await requireRole(["ADMIN"]);
  const tab = parseSettingsTab(searchParams.aba);
  const tabs = <TabsUnderline ariaLabel="Parametrização" active={tab} scroll={false} tabs={PARAM_TABS.map((t) => ({ key: t.key, label: t.label, href: settingsHref(t.key) }))} />;

  if (tab === "usuarios") {
    const [users, units, departments] = await Promise.all([listUsers(session.companyId), listBusinessUnits(session.companyId), listDepartments(session.companyId)]);
    return (
      <div className="supply-settings">
        <div className="supply-settings__tabs">{tabs}</div>
        <UsersPanel users={users} units={units} departments={departments} currentUserId={session.userId} />
      </div>
    );
  }

  if (tab === "empresas" || tab === "setores") {
    const [units, users, departments] = await Promise.all([
      listBusinessUnits(session.companyId),
      listSetupUsers(session.companyId),
      tab === "setores" ? listDepartments(session.companyId) : Promise.resolve([]),
    ]);
    return (
      <div className="supply-settings">
        <div className="supply-settings__tabs">{tabs}</div>
        {tab === "empresas" ? <BusinessUnitsPanel units={units} users={users} /> : <DepartmentsPanel departments={departments} units={units} users={users} />}
      </div>
    );
  }

  const company = await getCompany(session.companyId);
  if (!company) notFound();
  const current = PARAM_TABS.find((t) => t.key === "empresa")!;
  return (
    <div className="fin-content">
      {tabs}
      <PageHeading title={current.label} subtitle={current.description} />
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
