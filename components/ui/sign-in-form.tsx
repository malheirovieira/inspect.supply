"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AuthPasswordField, AuthTextField } from "@/components/auth/split/AuthFields";
import { AuthDivider, AuthLegal, AuthSocialButtons, AuthSubmitButton } from "@/components/auth/supply/SupplyAuthControls";
import { clearOpenTabs } from "@/lib/auth/signOut";
import { postLoginHref } from "@/lib/auth/postLogin";
import { LOGIN_CONTENT } from "@/lib/content/supplyContent";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

export default function SignInForm({ initialError }: { initialError?: string | null }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(initialError ?? null);
  const [loading, setLoading] = useState(false);
  const [socialBusy, setSocialBusy] = useState(false);

  useEffect(() => {
    clearOpenTabs();
  }, []);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (loading) return;
    const identifier = email.trim();
    // Login por telefone ainda não existe no Supabase do Supply.
    if (!identifier.includes("@")) {
      setError(LOGIN_CONTENT.phoneNotice);
      return;
    }
    setError(null);
    setLoading(true);

    try {
      const supabase = createSupabaseBrowserClient();
      const { error: signInError } = await supabase.auth.signInWithPassword({ email: identifier, password });
      if (signInError) {
        const banned = signInError.code === "user_banned" || /banned/i.test(signInError.message);
        setError(banned ? "Seu acesso foi desativado. Fale com o administrador da empresa." : "E-mail ou senha inválidos.");
        setLoading(false);
        return;
      }
      // O servidor decide o destino (app/auth/destino): rota de retorno (?next=) ou o Supply News.
      router.push(postLoginHref(new URLSearchParams(window.location.search).get("next")));
      router.refresh();
    } catch {
      setError("Não foi possível concluir o login. Tente novamente.");
      setLoading(false);
    }
  }

  return (
    <>
      <AuthSocialButtons disabled={loading} onError={setError} onBusyChange={setSocialBusy} />
      <AuthLegal />
      <AuthDivider />
      <form onSubmit={handleSubmit} className="ta-form" aria-busy={loading}>
        <AuthTextField
          id="email" label={LOGIN_CONTENT.identifierLabel} type="text" required autoComplete="username"
          value={email} onChange={(e) => setEmail(e.target.value)}
        />
        <AuthPasswordField
          id="password" label="Senha" required autoComplete="current-password"
          value={password} onChange={(e) => setPassword(e.target.value)}
        />
        <p className="ta-forgot"><Link href="/recuperar-senha">Esqueceu a senha?</Link></p>
        {error && <p role="alert" className="ta-error">{error}</p>}
        <AuthSubmitButton loading={loading} disabled={socialBusy}>Entrar</AuthSubmitButton>
      </form>
    </>
  );
}
