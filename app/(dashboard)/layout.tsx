import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { GeistSans } from "geist/font/sans";
import { AppShell } from "@/components/layout/AppShell";
import { PageTransition } from "@/components/layout/PageTransition";
import { NotificationsProvider } from "@/components/layout/NotificationsProvider";
import type { UserProfileInfo } from "@/components/layout/ProfileDialog";
import { requireSession } from "@/lib/session";
import { ROLE_LABELS } from "@/lib/config/supplyModules";
import { getCompany } from "@/services/company";

// Moldura do sistema: barra do topo, barra de módulos e as telas em abas
// (janelas). modal: slot paralelo @modal (janelas por rota interceptada,
// como "Em breve") — fora da PageTransition, para a página de baixo seguir montada.
export default async function DashboardGroupLayout({ children, modal }: { children: React.ReactNode; modal: React.ReactNode }) {
  const session = await requireSession();
  const embeddedTab = (await headers()).get("x-supply-tab") === "1";

  // Conta criada com senha temporária: troca a senha antes de tudo.
  if (session.mustChangePassword) redirect("/trocar-senha");

  const company = await getCompany(session.companyId);
  const companyName = company?.legalName?.trim() || company?.name || "Sua empresa";

  const profile: UserProfileInfo = {
    legalName: session.name,
    displayName: session.displayName,
    avatarUrl: session.avatarUrl,
    email: session.email,
    companyName: company?.name ?? null,
    roleLabel: ROLE_LABELS[session.role] ?? session.role,
    planName: null,
    createdAtLabel: new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "long", year: "numeric", timeZone: "America/Sao_Paulo" }).format(session.createdAt),
  };

  return (
    <div className={`${GeistSans.variable} shell-font`}>
      <NotificationsProvider key={`${session.companyId}:${session.userId}`} enabled={!embeddedTab}>
        <AppShell
          profile={profile}
          companyName={companyName}
          role={session.role}
          userId={session.userId}
          companyId={session.companyId}
          embeddedTab={embeddedTab}
          signedInAt={session.signedInAt ?? "active"}
        >
          <PageTransition>{children}</PageTransition>
          {modal}
        </AppShell>
      </NotificationsProvider>
    </div>
  );
}
