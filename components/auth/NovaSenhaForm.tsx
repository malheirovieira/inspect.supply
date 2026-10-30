"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Lock } from "lucide-react";
import { changePassword } from "@/app/trocar-senha/actions";
import { IconInput } from "@/components/auth/IconInput";
import { AuthNotes } from "@/components/auth/AuthNotes";
import { Button } from "@/components/ui/shadcn/button";
import { Card, CardContent } from "@/components/ui/shadcn/card";

// Reaproveita a mesma action de troca de senha (app/trocar-senha/actions.ts)
// — ela já faz supabase.auth.updateUser({password}) na sessão atual, que
// aqui é a sessão de recuperação criada pelo callback. Única diferença do
// fluxo de /trocar-senha: sucesso manda pro login (sessão de recuperação é
// de uso único, melhor pedir login de novo) em vez de pro dashboard.
// Visual: o mesmo de login/cadastro (AuthLayout + cartão + IconInput).
export function NovaSenhaForm({ notes }: { notes: string[] }) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (password.length < 8) {
      setError("A senha precisa ter pelo menos 8 caracteres.");
      return;
    }
    if (password !== confirmPassword) {
      setError("As senhas não coincidem.");
      return;
    }

    setLoading(true);
    const result = await changePassword(password);
    setLoading(false);

    if ("error" in result) {
      setError(result.error);
      return;
    }

    setSuccess(true);
    setTimeout(() => router.push("/login"), 2000);
  }

  if (success) {
    return (
      <Card className="w-full max-w-md rounded-card bg-white shadow-card">
        <CardContent className="flex flex-col items-center gap-4 p-6 text-center">
          <span className="grid size-12 place-items-center rounded-full">
            <CheckCircle2 aria-hidden className="size-6 text-neutral-700" />
          </span>
          <h2 className="text-lg font-semibold text-neutral-950">Senha redefinida!</h2>
          <p className="text-sm text-neutral-600">Redirecionando para o login...</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="w-full max-w-md rounded-card bg-white shadow-card">
      <CardContent className="flex flex-col gap-6 p-6">
        <form onSubmit={handleSubmit} className="flex flex-col gap-6">
          <AuthNotes items={notes} />

          <IconInput
            id="password"
            label="Nova senha"
            icon={Lock}
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <IconInput
            id="confirmPassword"
            label="Confirmar nova senha"
            icon={Lock}
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
          />

          {error && (
            <p role="alert" className="-mt-2 text-sm text-red-600">
              {error}
            </p>
          )}

          <Button type="submit" disabled={loading} className="h-12 w-full text-base font-medium">
            {loading ? "Salvando..." : "Redefinir senha"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
