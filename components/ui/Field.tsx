import { cn } from "@/lib/utils";
import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";
import { RequiredMark } from "@/components/ui/RequiredMark";

export function FieldLabel({
  label,
  required,
  error,
  children,
  className,
}: {
  label: string;
  required?: boolean;
  // Mensagem de validação embaixo do campo (passe também aria-invalid no input).
  error?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={cn("fin-field-label", className)}>
      <span>
        {label}
        {required && <RequiredMark />}
      </span>
      {children}
      {error && <span className="fin-field-error">{error}</span>}
    </label>
  );
}

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn("fin-input", className)} {...props} />;
}

export function Textarea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn("fin-input", className)} {...props} />;
}

export function Select({ className, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={cn("fin-input", className)} {...props} />;
}
