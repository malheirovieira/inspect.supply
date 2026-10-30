"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AuthPasswordField, AuthTextField } from "@/components/auth/split/AuthFields";
import { AuthSubmitButton, RememberAccess, REMEMBER_EMAIL_KEY, rememberAccessEmail } from "@/components/auth/supply/SupplyAuthControls";
import { clearOpenTabs } from "@/lib/auth/signOut";
import { postLoginHref } from "@/lib/auth/postLogin";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

export default function SignInForm({ initialError }: { initialError?: string | null }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberEmail, setRememberEmail] = useState(true);
  const [error, setError] = useState<string | null>(initialError ?? null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    clearOpenTabs();
    try {
      const saved = localStorage.getItem(REMEMBER_EMAIL_KEY);
      if (saved) setEmail(saved);
    } catch { /* Storage indisponível: segue sem preencher. */ }
  }, []);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (loading) return;
    setError(null);
    setLoading(true);

    try {
      const supabase = createSupabaseBrowserClient();
      const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
      if (signInError) {
        const banned = signInError.code === "user_banned" || /banned/i.test(signInError.message);
        setError(banned ? "Seu acesso foi desativado. Fale com o administrador da empresa." : "E-mail ou senha inválidos.");
        setLoading(false);
        return;
      }
      rememberAccessEmail(email, rememberEmail);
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
      <form onSubmit={handleSubmit} className="ta-form" aria-busy={loading}>
        <AuthTextField
          id="email" label="E-mail" type="email" required autoComplete="username"
          value={email} onChange={(e) => setEmail(e.target.value)}
        />
        <AuthPasswordField
          id="password" label="Senha" required autoComplete="current-password"
          value={password} onChange={(e) => setPassword(e.target.value)}
        />
        <p className="ta-forgot"><Link href="/recuperar-senha">Esqueceu a senha?</Link></p>
        <RememberAccess checked={rememberEmail} onChange={setRememberEmail} />
        {error && <p role="alert" className="ta-error">{error}</p>}
        <AuthSubmitButton loading={loading}>Entrar</AuthSubmitButton>
      </form>
    </>
  );
}
