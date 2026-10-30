"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  AnimatedSidebar,
  AnimatedSidebarContent,
  AnimatedSidebarInset,
  AnimatedSidebarProvider,
  useAnimatedSidebar,
} from "@/components/ui/animated-sidebar";
import { activeRailLink, railModules, type RailNavModule } from "@/lib/navigation/railNavigation";
import { tabsStorageKey } from "@/lib/navigation/openTabs";
import { ShellNoticeHost } from "@/components/ui/redesign/ShellNotice";
import { cn } from "@/lib/utils";
import { AccountButton, TopBar, TopUtilities } from "./TopBar";
import { TopNav } from "./TopNav";
import { OpenTabsProvider } from "./OpenTabs";
import { TabWorkspace } from "./TabWindows";
import { EmbeddedTabBridge } from "./EmbeddedTabBridge";
import { EmbeddedWorkspaceProvider } from "./WorkTabsProvider";
import { UnsavedChangesProvider } from "./UnsavedChanges";
import { ScrollToHash } from "./ScrollToHash";
import type { UserProfileInfo } from "./ProfileDialog";

// Moldura do Supply (a casca do Talent com o menu superior): barra do topo
// (nome da empresa · busca), barra de módulos com a foto na ponta esquerda e
// os atalhos (janelas abertas, Ajuda, sino) na direita, e as telas em abas
// dentro de janelas (TabWorkspace). Cada aba é um quadro (iframe) com a
// própria página — embeddedTab — que só desenha o conteúdo e conversa com a
// moldura pela ponte (EmbeddedTabBridge). No celular (< 768px), a barra de
// módulos vira uma gaveta aberta pelo botão do topo.

type ShellProps = {
  children: ReactNode;
  profile: UserProfileInfo;
  companyName: string;
  role: string;
  userId: string;
  companyId: string;
  embeddedTab: boolean;
  signedInAt: string;
};

export function AppShell({ children, profile: initialProfile, companyName, role, userId, companyId, embeddedTab, signedInAt }: ShellProps) {
  // Foto/nome atualizam na hora em que o perfil é salvo; quando o layout
  // re-renderiza com dados novos, sincroniza.
  const [profile, setProfile] = useState(initialProfile);
  useEffect(() => setProfile(initialProfile), [initialProfile]);
  const onProfileSaved = (next: { displayName: string; avatarUrl: string | null }) => setProfile((current) => ({ ...current, ...next }));

  const modules = useMemo(() => railModules({ role }), [role]);

  const frame = (
    <div className="fin-shell fin-shell--redesign fin-shell--menu-page fin-shell--topnav h-svh bg-white">
      <AnimatedSidebarProvider defaultOpen={false} keyboardShortcut={false} className="fin-shell__frame h-full min-h-0 overflow-hidden bg-white">
        {!embeddedTab && <MobileDrawer modules={modules} />}
        <AnimatedSidebarInset className="fin-shell__main fin-main min-h-0 overflow-y-auto bg-page">
          {!embeddedTab && (
            <Suspense fallback={null}>
              <Header modules={modules} role={role} companyName={companyName} profile={profile} onProfileSaved={onProfileSaved} />
            </Suspense>
          )}
          <ScrollToHash />
          {embeddedTab ? children : <TabWorkspace>{children}</TabWorkspace>}
          {embeddedTab && <EmbeddedTabBridge modules={modules} />}
        </AnimatedSidebarInset>
      </AnimatedSidebarProvider>
    </div>
  );

  return (
    <UnsavedChangesProvider>
      {embeddedTab ? (
        <EmbeddedWorkspaceProvider>
          {frame}
          <ShellNoticeHost />
        </EmbeddedWorkspaceProvider>
      ) : (
        <OpenTabsProvider modules={modules} storageKey={tabsStorageKey(companyId, userId)} signedInAt={signedInAt}>
          {frame}
          <ShellNoticeHost />
        </OpenTabsProvider>
      )}
    </UnsavedChangesProvider>
  );
}

function Header({ modules, role, companyName, profile, onProfileSaved }: {
  modules: RailNavModule[]; role: string; companyName: string; profile: UserProfileInfo; onProfileSaved: (next: { displayName: string; avatarUrl: string | null }) => void;
}) {
  const context = useAnimatedSidebar();
  const pathname = usePathname();
  const search = useSearchParams()?.toString() ?? "";
  return (
    <div className="shell-header shell-header--top">
      <TopBar role={role} identity={{ companyName, role, profile, onProfileSaved }} />
      {!context.isMobile && (
        <TopNav
          modules={modules}
          pathname={pathname}
          search={search}
          counts={{}}
          dots={{}}
          start={<AccountButton profile={profile} onProfileSaved={onProfileSaved} />}
          end={<TopUtilities />}
        />
      )}
    </div>
  );
}

// Celular: a barra de módulos vira uma gaveta com os mesmos módulos e telas.
function MobileDrawer({ modules }: { modules: RailNavModule[] }) {
  const context = useAnimatedSidebar();
  const pathname = usePathname();
  const active = activeRailLink(pathname, "", modules);
  if (!context.isMobile) return null;
  return (
    <AnimatedSidebar collapsible="offcanvas" className="shell-drawer">
      <AnimatedSidebarContent>
        <nav aria-label="Módulos" className="shell-drawer__nav">
          {modules.map((m) => (
            <section key={m.id} className="shell-drawer__group">
              <h2 className="shell-drawer__title">{m.name}</h2>
              <ul>
                {m.links.map((link) => (
                  <li key={link.id}>
                    <Link
                      href={link.href}
                      onClick={() => context.setOpenMobile(false)}
                      className={cn("shell-drawer__link", active?.linkId === link.id && "shell-drawer__link--active")}
                      data-soon={link.soon || undefined}
                    >
                      {link.name}
                      {link.soon && <span className="shell-drawer__soon">Em breve</span>}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </nav>
      </AnimatedSidebarContent>
    </AnimatedSidebar>
  );
}
