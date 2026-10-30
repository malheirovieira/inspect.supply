import { CheckCircle2 } from "lucide-react";

// Lembretes curtos no topo do cartão das telas de senha (os itens que
// ficavam no painel escuro do layout antigo, AuthShell — removido em
// 2026-10-06).
export function AuthNotes({ items }: { items: string[] }) {
  return (
    <ul className="m-0 flex list-none flex-col gap-2 rounded-xl bg-neutral-50 p-4">
      {items.map((item) => (
        <li key={item} className="flex items-start gap-2 text-sm text-neutral-600">
          <CheckCircle2 aria-hidden className="mt-0.5 size-4 shrink-0 text-neutral-500" />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}
