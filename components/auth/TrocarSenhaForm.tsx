"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { POST_LOGIN_PATH } from "@/lib/auth/postLogin";
import { Lock } from "lucide-react";
import { changePassword } from "@/app/trocar-senha/actions";
import { IconInput } from "@/components/auth/IconInput";
import { AuthNotes } from "@/components/auth/AuthNotes";
import { Button } from "@/components/ui/shadcn/button";
import { Card, CardContent } from "@/components/ui/shadcn/card";

// Primeiro acesso com senha temporária — mesmo visual de login/cadastro
// (AuthLayout + cartão + IconInput + botão preto).
export function TrocarSenhaForm({ notes }: { notes: string[] }) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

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

    // Primeiro acesso com senha temporária: mesmo destino do login.
    router.push(POST_LOGIN_PATH);
    router.refresh();
  }

  return (
    <Card className="w-full max-w-md rounded-card bg-white shadow-card">
      <CardContent className="flex flex-col gap-6 p-6">
        <form onSubmit={handleSubmit} className="flex flex-col gap-6">
          <div>
            <h2 className="text-lg font-semibold text-neutral-950">Defina sua senha</h2>
            <p className="mt-1 text-sm text-neutral-500">
              Esta é a primeira vez que você acessa — troque a senha temporária antes de continuar.
            </p>
          </div>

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
            {loading ? "Salvando..." : "Trocar senha e continuar"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
