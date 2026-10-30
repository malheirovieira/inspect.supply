"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { forwardRef, useEffect, useRef, useState } from "react";
import { KeyRound, LogOut, X } from "lucide-react";
import { signOutAndLeave } from "@/lib/auth/signOut";
import { Button } from "@/components/ui/Button";
import { LOGO_ALLOWED_TYPES, validateLogoFile } from "@/lib/onboarding/companyProfile";
import { MAX_DISPLAY_NAME } from "@/lib/profile/userProfile";
import { updateMyProfile } from "@/app/actions/profile";
import { UserAvatar } from "./UserAvatar";

export type UserProfileInfo = {
  // Nome legal (ficha) — só leitura, usado como padrão quando o de exibição
  // fica vazio.
  legalName: string;
  displayName: string;
  avatarUrl: string | null;
  email: string;
  companyName: string | null;
  roleLabel: string;
  planName: string | null;
  createdAtLabel: string;
};

// Modal "Meu perfil" (<dialog> nativo, como o ConfirmDialog): foto e nome de
// exibição editáveis; e-mail, empresa, papel, plano e data só leitura. Abre
// pelo clique no perfil do menu lateral — não navega.
export const ProfileDialog = forwardRef<
  HTMLDialogElement,
  // showSignOut: casca com menu superior, onde o "Sair" da barra saiu
  // (2026-10-30) e passou a ficar aqui.
  { profile: UserProfileInfo; onSaved: (next: { displayName: string; avatarUrl: string | null }) => void; showSignOut?: boolean }
>(function ProfileDialog({ profile, onSaved, showSignOut = false }, ref) {
  const router = useRouter();
  const [leaving, setLeaving] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(profile.displayName);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [removeAvatar, setRemoveAvatar] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!file) {
      setPreview(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  // Ao fechar sem salvar, descarta o que foi mexido.
  function reset() {
    setName(profile.displayName);
    setFile(null);
    setRemoveAvatar(false);
    setError(null);
    if (fileRef.current) fileRef.current.value = "";
  }

  function close() {
    if (typeof ref === "object" && ref?.current) ref.current.close();
  }

  const shownAvatar = preview ?? (removeAvatar ? null : profile.avatarUrl);
  const previewName = name.trim() || profile.legalName;
  const dirty = name.trim() !== profile.displayName.trim() || file !== null || removeAvatar;

  async function handleSave() {
    setSaving(true);
    setError(null);
    const form = new FormData();
    form.set("displayName", name);
    if (file) form.set("avatar", file);
    else if (removeAvatar) form.set("removeAvatar", "1");
    try {
      const result = await updateMyProfile(form);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      onSaved({ displayName: result.displayName, avatarUrl: result.avatarUrl });
      setFile(null);
      setRemoveAvatar(false);
      setName(result.displayName);
      close();
      // Atualiza o que vem do servidor (ex.: a saudação do Início).
      router.refresh();
    } catch {
      setError("Não foi possível salvar. Tente novamente.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <dialog
      ref={ref}
      className="fin-dialog fin-dialog--profile"
      aria-labelledby="profile-dialog-title"
      onClose={reset}
      onClick={(e) => {
        // clique no fundo (fora da caixa) fecha
        if (e.target === e.currentTarget) e.currentTarget.close();
      }}
    >
      <div className="fin-dialog__body">
        <div className="mb-5 flex items-center justify-between">
          <h2 id="profile-dialog-title" className="fin-heading m-0">
            Meu perfil
          </h2>
          <button
            type="button"
            onClick={close}
            aria-label="Fechar"
            className="grid size-8 place-items-center rounded-lg text-neutral-500 hover:bg-neutral-100 hover:text-neutral-950"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="flex items-center gap-4">
          <UserAvatar name={previewName} src={shownAvatar} className="size-16 text-lg" />
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="secondary" onClick={() => fileRef.current?.click()}>
              {shownAvatar ? "Trocar foto" : "Enviar foto"}
            </Button>
            {shownAvatar && (
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setFile(null);
                  setRemoveAvatar(true);
                  if (fileRef.current) fileRef.current.value = "";
                }}
              >
                Remover foto
              </Button>
            )}
          </div>
          <input
            ref={fileRef}
            type="file"
            accept={LOGO_ALLOWED_TYPES.join(",")}
            className="hidden"
            onChange={(e) => {
              const picked = e.target.files?.[0];
              if (!picked) return;
              const invalid = validateLogoFile(picked);
              if (invalid) {
                setError(invalid);
                e.target.value = "";
                return;
              }
              setError(null);
              setRemoveAvatar(false);
              setFile(picked);
            }}
          />
        </div>
        <p className="mt-2 text-xs text-neutral-500">PNG, JPG ou WebP, até 2MB. Sem foto, mostramos suas iniciais.</p>

        <label className="mt-5 block">
          <span className="text-sm font-medium text-neutral-950">Nome de exibição</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={MAX_DISPLAY_NAME}
            placeholder={profile.legalName}
            className="fin-input mt-1.5 w-full"
          />
          <span className="mt-1 block text-xs text-neutral-500">
            Aparece no menu e na saudação. Não altera o nome do cadastro ({profile.legalName}); em branco, usamos ele.
          </span>
        </label>

        <dl className="mt-5 grid grid-cols-[auto,1fr] gap-x-4 gap-y-2 rounded-lg bg-neutral-50 p-4 text-sm">
          <dt className="text-neutral-500">E-mail</dt>
          <dd className="m-0 truncate text-neutral-950">{profile.email}</dd>
          {profile.companyName && (
            <>
              <dt className="text-neutral-500">Empresa</dt>
              <dd className="m-0 truncate text-neutral-950">{profile.companyName}</dd>
            </>
          )}
          <dt className="text-neutral-500">Papel</dt>
          <dd className="m-0 text-neutral-950">{profile.roleLabel}</dd>
          {profile.planName && (
            <>
              <dt className="text-neutral-500">Plano</dt>
              <dd className="m-0 text-neutral-950">{profile.planName}</dd>
            </>
          )}
          <dt className="text-neutral-500">Conta criada em</dt>
          <dd className="m-0 text-neutral-950">{profile.createdAtLabel}</dd>
        </dl>

        {error && (
          <p role="alert" className="mt-4 text-sm text-red-700">
            {error}
          </p>
        )}

        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex gap-1">
            <Link
              href="/trocar-senha"
              onClick={close}
              className="flex min-h-9 items-center gap-2 rounded-lg px-2 text-sm font-medium text-neutral-600 hover:bg-neutral-100 hover:text-neutral-950"
            >
              <KeyRound className="size-4" />
              Trocar senha
            </Link>
            {showSignOut && (
              <button
                type="button"
                onClick={() => { setLeaving(true); void signOutAndLeave(); }}
                disabled={leaving}
                className="flex min-h-9 items-center gap-2 rounded-lg px-2 text-sm font-medium text-neutral-600 hover:bg-neutral-100 hover:text-neutral-950 disabled:opacity-60"
                data-profile-sign-out
              >
                <LogOut className="size-4" />
                {leaving ? "Saindo..." : "Sair da conta"}
              </button>
            )}
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={close}>
              Cancelar
            </Button>
            <Button type="button" onClick={handleSave} disabled={!dirty || saving}>
              {saving ? "Salvando..." : "Salvar"}
            </Button>
          </div>
        </div>
      </div>
    </dialog>
  );
});
