"use client";

import { Suspense, useState, type FormEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Mail, MailCheck } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { AuthLayout } from "@/components/auth/AuthLayout";
import { IconInput } from "@/components/auth/IconInput";
import { Button } from "@/components/ui/shadcn/button";
import { Card, CardContent } from "@/components/ui/shadcn/card";

// Mesmo visual de login/cadastro (components/ui/sign-in-form.tsx).

// useSearchParams() exige um limite de Suspense ao redor (senão o build
// falha: "should be wrapped in a suspense boundary") — só o aviso de "link
// inválido" depende da query string, então só ele fica dentro do Suspense,
// o resto da tela nunca pisca em branco esperando isso resolver.
function LinkInvalidoAviso() {
  const searchParams = useSearchParams();
  if (searchParams.get("erro") !== "link_invalido") return null;
  return (
    <p role="alert" className="text-sm text-red-600">
      Esse link expirou ou já foi usado. Peça um novo abaixo.
    </p>
  );
}

export default function RecuperarSenhaPage() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    const supabase = createSupabaseBrowserClient();
    // Sem redirectTo, o Supabase manda o link de volta pra Site URL padrão do
    // projeto — o callback troca o código por sessão e leva pra tela de nova
    // senha (app/auth/callback/route.ts). window.location.origin funciona em
    // qualquer ambiente (dev/produção) sem precisar de env var nova.
    await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/auth/callback?next=/recuperar-senha/nova-senha`,
    });
    setLoading(false);
    // Sempre mostra sucesso, mesmo se o e-mail não existir — evita revelar
    // quais e-mails estão cadastrados.
    setSent(true);
  }

  if (sent) {
    return (
      <AuthLayout title="Verifique seu e-mail" subtitle="O link de redefinição está a caminho.">
        <Card className="w-full max-w-md rounded-card bg-white shadow-card">
          <CardContent className="flex flex-col items-center gap-6 p-6 text-center">
            <span className="grid size-12 place-items-center rounded-full">
              <MailCheck aria-hidden className="size-6 text-neutral-700" />
            </span>
            <p className="text-sm leading-6 text-neutral-600">
              Se houver uma conta com <strong className="font-medium text-neutral-900">{email}</strong>, enviamos um link
              para redefinir a senha. O link expira sozinho depois de um tempo, por segurança.
            </p>
            <Button asChild className="h-12 w-full text-base font-medium">
              <Link href="/login">Voltar para o login</Link>
            </Button>
            <button type="button" onClick={() => setSent(false)} className="text-sm text-neutral-500 hover:text-neutral-900 hover:underline">
              Não recebeu? Tentar outro e-mail
            </button>
          </CardContent>
        </Card>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Esqueceu sua senha?" subtitle="Informe seu e-mail e enviaremos um link de redefinição.">
      <Card className="w-full max-w-md rounded-card bg-white shadow-card">
        <CardContent className="flex flex-col gap-6 p-6">
          <form onSubmit={handleSubmit} className="flex flex-col gap-6">
            <Suspense fallback={null}>
              <LinkInvalidoAviso />
            </Suspense>

            <IconInput
              id="email"
              label="E-mail"
              icon={Mail}
              type="email"
              required
              autoComplete="email"
              placeholder="Digite seu e-mail"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />

            <Button type="submit" disabled={loading} className="h-12 w-full text-base font-medium">
              {loading ? "Enviando..." : "Enviar link"}
            </Button>
          </form>

          <p className="mt-2 text-center text-sm text-neutral-500">
            Lembrou a senha?{" "}
            <Link href="/login" className="text-neutral-900 hover:underline">
              Voltar para o login
            </Link>
          </p>
        </CardContent>
      </Card>
    </AuthLayout>
  );
}
