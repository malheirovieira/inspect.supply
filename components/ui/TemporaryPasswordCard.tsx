"use client";

import { useState } from "react";
import { Copy, Check } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { copyToClipboard } from "@/lib/clipboard";
import { SectionLabel } from "@/components/ui/SectionLabel";

export function TemporaryPasswordCard({
  email,
  temporaryPassword,
  onDismiss,
  dismissLabel = "Concluir",
}: {
  email: string;
  temporaryPassword: string;
  onDismiss: () => void;
  dismissLabel?: string;
}) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    setCopied(await copyToClipboard(temporaryPassword));
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <Card className="flex flex-col gap-3" style={{ borderColor: "var(--action-primary)" }}>
      <SectionLabel>ACESSO CRIADO</SectionLabel>
      <p className="m-0 text-sm text-secondary-label">
        Repasse essa senha manualmente pra <strong>{email}</strong> — ela só aparece aqui, uma única vez.
      </p>
      <div className="flex items-center gap-2">
        <code className="flex-1 select-all rounded-md bg-[var(--surface-muted)] px-3.5 py-2.5 text-lg tracking-wider">
          {temporaryPassword}
        </code>
        <Button type="button" variant="secondary" onClick={handleCopy}>
          {copied ? <Check size={14} /> : <Copy size={14} />}
          {copied ? "Copiada" : "Copiar"}
        </Button>
      </div>
      <div className="flex justify-end">
        <Button type="button" variant="secondary" onClick={onDismiss}>
          {dismissLabel}
        </Button>
      </div>
    </Card>
  );
}
