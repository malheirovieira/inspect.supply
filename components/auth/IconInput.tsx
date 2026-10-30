import { forwardRef, type InputHTMLAttributes } from "react";
import type { LucideIcon } from "lucide-react";
import { Input } from "@/components/ui/shadcn/input";
import { Label } from "@/components/ui/shadcn/label";

// Campo do formulário de login/cadastro: rótulo + caixa com ícone à
// esquerda (mesmo desenho do sign-in-form de referência).
export const IconInput = forwardRef<
  HTMLInputElement,
  InputHTMLAttributes<HTMLInputElement> & { id: string; label: string; icon: LucideIcon }
>(function IconInput({ id, label, icon: Icon, ...props }, ref) {
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      <div className="flex h-12 items-center gap-2 rounded-[var(--radius-control)] border border-transparent bg-[var(--field-bg)] px-3.5 transition-colors hover:bg-[var(--field-bg-hover)] focus-within:border-[var(--accent)] focus-within:bg-white focus-within:ring-[3px] focus-within:ring-[var(--focus-halo)]">
        <Icon aria-hidden="true" className="h-5 w-5 shrink-0 text-neutral-500" />
        <Input
          {...props}
          ref={ref}
          id={id}
          className="h-full border-0 bg-transparent px-0 shadow-none hover:bg-transparent focus-visible:bg-transparent focus-visible:ring-0"
        />
      </div>
    </div>
  );
});
