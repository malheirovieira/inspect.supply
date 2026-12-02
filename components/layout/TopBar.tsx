"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { HelpIcon, PanelIcon } from "./shellIcons";
import { SUPPORT_URL } from "@/lib/config/support";
import { AnimatedSidebarTrigger, useAnimatedSidebar } from "@/components/ui/animated-sidebar";
import { ModuleSearch } from "./ModuleSearch";
import { NotificationBell } from "./NotificationBell";
import { OpenWindowsButton } from "./WindowSwitcher";
import { ProfileDialog, type UserProfileInfo } from "./ProfileDialog";
import { UserAvatar } from "./UserAvatar";
import { DESKTOP_SIGN_OUT_EVENT, signOutAndLeave } from "@/lib/auth/signOut";

// Barra do topo, montada UMA vez no AppShell: à esquerda o nome da empresa
// (razão social, quando cadastrada — abre a Parametrização para o ADMIN), no
// centro a busca (máx. 480px). No desktop, a foto e os atalhos ficam nas
// pontas da barra de módulos (AccountButton/TopUtilities no TopNav); o
// contêiner de ações continua aqui porque o app desktop coloca nele os
// botões da janela. No celular, tudo fica no topo, com o botão da gaveta.
export type TopBarIdentity = {
  companyName: string;
  role: string;
  profile: UserProfileInfo;
  onProfileSaved: (next: { displayName: string; avatarUrl: string | null }) => void;
};

export function TopBar({ role, identity }: { role: string; identity: TopBarIdentity }) {
  const sidebar = useAnimatedSidebar();
  const label = sidebar.openMobile ? "Fechar menu" : "Abrir menu";

  // App desktop (Electron): "Sair da conta" escolhido no X do aplicativo.
  useEffect(() => {
    const leave = () => { void signOutAndLeave(); };
    window.addEventListener(DESKTOP_SIGN_OUT_EVENT, leave);
    return () => window.removeEventListener(DESKTOP_SIGN_OUT_EVENT, leave);
  }, []);

  return (
    <header className="shell-topbar shell-topbar--top">
      <div className="shell-topbar__brand">
        {sidebar.isMobile && (
          <AnimatedSidebarTrigger aria-label={label} className="shell-topbar__toggle">
            <PanelIcon size={18} strokeWidth={1.7} />
          </AnimatedSidebarTrigger>
        )}
        {identity.role === "ADMIN" ? (
          <Link href="/configuracoes" className="shell-topbar__company" title="Parametrização da empresa" data-topbar-company>
            {identity.companyName}
          </Link>
        ) : (
          <span className="shell-topbar__company" data-topbar-company>
            {identity.companyName}
          </span>
        )}
      </div>
      <div className="shell-topbar__search">
        <ModuleSearch role={role} />
      </div>
      <div className="shell-topbar__actions">
        {sidebar.isMobile && (
          <>
            <TopUtilities />
            <AccountButton profile={identity.profile} onProfileSaved={identity.onProfileSaved} />
          </>
        )}
      </div>
    </header>
  );
}

// Janelas abertas (contador + lista; Alt+Q alterna), Ajuda e sino. Sair da
// conta fica no Meu perfil e, no app desktop, no X do aplicativo.
export function TopUtilities() {
  return (
    <>
      <OpenWindowsButton />
      <a href={SUPPORT_URL} target="_blank" rel="noreferrer" className="shell-topbar__icon" aria-label="Ajuda e suporte (abre o WhatsApp)" data-topbar-help>
        <HelpIcon size={18} strokeWidth={1.6} />
      </a>
      <NotificationBell variant="shell" />
    </>
  );
}

// Foto da pessoa → Meu perfil (com "Sair da conta").
export function AccountButton({ profile, onProfileSaved }: { profile: UserProfileInfo; onProfileSaved: TopBarIdentity["onProfileSaved"] }) {
  const profileRef = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={`Minha conta: ${profile.displayName}`}
        onClick={() => profileRef.current?.showModal()}
        className="shell-topbar__account"
        data-topbar-account
      >
        {profile.avatarUrl ? (
          <UserAvatar name={profile.displayName} src={profile.avatarUrl} className="size-8 bg-[var(--shell-avatar-bg)] text-[11.5px] font-semibold text-[var(--shell-ink)]" />
        ) : (
          <span className="supply-brand-avatar"><img src="/logo-s.png" alt="" /></span>
        )}
      </button>
      <ProfileDialog ref={profileRef} profile={profile} onSaved={onProfileSaved} showSignOut />
    </>
  );
}
