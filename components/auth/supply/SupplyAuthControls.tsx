"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { GoogleIcon, MicrosoftIcon, AppleIcon } from "@/components/auth/BrandIcons";
import { postLoginHref } from "@/lib/auth/postLogin";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

// Mesma chave e mesma persistência de e-mail do login anterior.
// "Manter acesso" não muda cookies, duração ou regras da sessão Supabase.
export const REMEMBER_EMAIL_KEY = "inspect-supply:remember-email";
export function rememberAccessEmail(email: string, remember: boolean) {
  try {
    if (remember) localStorage.setItem(REMEMBER_EMAIL_KEY, email);
    else localStorage.removeItem(REMEMBER_EMAIL_KEY);
  } catch { /* Storage indisponível: a autenticação continua normalmente. */ }
}

export function RememberAccess({ checked, onChange, tight = false }: { checked: boolean; onChange: (checked: boolean) => void; tight?: boolean }) {
  return (
    <div className={`ta-check${tight ? " ta-check--tight" : ""}`}>
      <input id="remember" name="remember" type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <label htmlFor="remember">Manter acesso</label>
    </div>
  );
}

export function AuthSubmitButton({ loading, disabled, tight = false, children }: { loading: boolean; disabled?: boolean; tight?: boolean; children: ReactNode }) {
  return (
    <button type="submit" disabled={loading || disabled} aria-busy={loading} className={`ta-primary${tight ? " ta-primary--tight" : ""}`}>
      {loading && <Loader2 className="ta-spinner" size={16} aria-hidden="true" />}
      {children}
    </button>
  );
}

export function AuthDivider() { return <div className="ta-divider" aria-hidden="true"><span>ou</span></div>; }

export function AuthLegal({ signup = false }: { signup?: boolean }) {
  return (
    <p className={`ta-legal${signup ? " ta-legal--center" : ""}`}>
      {signup ? "Ao clicar em Aceite e cadastre-se, você aceita o " : "Ao continuar, você aceita o "}
      <Link href="/termos">Contrato do Usuário</Link>, a <Link href="/politica-de-privacidade">Política de Privacidade</Link> e a {" "}
      {/* TODO: ligar à Política de Cookies quando a rota existir. */}
      <Link href="#">Política de Cookies</Link> do Supply.
    </p>
  );
}

export function AuthSocialButtons({ signup = false, disabled = false, onError, onBusyChange }: {
  signup?: boolean;
  disabled?: boolean;
  onError: (error: string | null) => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const [loading, setLoading] = useState(false);

  // Reaproveita exclusivamente o provedor e o callback já existentes.
  // O callback mantém a regra: OAuth entra apenas em contas já cadastradas.
  async function handleGoogle() {
    onError(null);
    setLoading(true);
    onBusyChange(true);
    try {
      const response = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/settings`, {
        headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY! },
      }).catch(() => null);
      if (response?.ok) {
        const settings = await response.json() as { external?: Record<string, boolean> };
        if (!settings.external?.google) {
          onError("Entrar com Google ainda não está disponível. Use e-mail e senha.");
          setLoading(false);
          onBusyChange(false);
          return;
        }
      }
      // Login: o servidor decide o destino (app/auth/destino); cadastro: Início.
      const next = signup ? "/dashboard" : postLoginHref(new URLSearchParams(window.location.search).get("next"));
      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}&origem=oauth` },
      });
      if (!error) return;
      onError("Não foi possível entrar com Google. Tente novamente.");
    } catch {
      onError("Não foi possível entrar com Google. Tente novamente.");
    }
    setLoading(false);
    onBusyChange(false);
  }

  return (
    <div className="ta-social-list">
      <button type="button" className="ta-social" disabled={disabled || loading} aria-busy={loading} onClick={handleGoogle}>
        {loading ? <Loader2 className="ta-spinner" size={18} aria-hidden="true" /> : <GoogleIcon />}
        <span>Continuar com o Google</span>
      </button>
      {/* TODO: Microsoft e Apple não têm integração no projeto. Conectar apenas quando configurados. */}
      <button type="button" className="ta-social" aria-disabled="true" title="Disponível em breve">
        <MicrosoftIcon /><span>{signup ? "Continuar com a Microsoft" : "Entrar com a Microsoft"}</span>
      </button>
      <button type="button" className="ta-social" aria-disabled="true" title="Disponível em breve">
        <AppleIcon /><span>{signup ? "Continuar com Apple" : "Entrar com Apple"}</span>
      </button>
    </div>
  );
}
