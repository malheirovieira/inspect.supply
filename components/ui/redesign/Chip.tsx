"use client";

import { X } from "lucide-react";
import { cn } from "@/lib/utils";

// Chip de competência (v2, seção 2.7): fundo cinza, raio 8px. Com `onRemove`
// ganha o "×" (botão de verdade, com aria-label).
export function Chip({ children, onRemove, removeLabel, className }: { children: string; onRemove?: () => void; removeLabel?: string; className?: string }) {
  return (
    <span className={cn("rx-chip", className)} data-chip={children}>
      {children}
      {onRemove && (
        <button type="button" className="rx-chip__remove" aria-label={removeLabel ?? `Remover ${children}`} onClick={onRemove}>
          <X aria-hidden size={12} />
        </button>
      )}
    </span>
  );
}

// Até `max` chips + "+N" (listas e cards).
export function ChipList({ items, max = 3, className }: { items: string[]; max?: number; className?: string }) {
  if (items.length === 0) return null;
  const shown = items.slice(0, max);
  const rest = items.length - shown.length;
  return (
    <span className={cn("inline-flex flex-wrap items-center gap-1", className)}>
      {shown.map((item) => (
        <Chip key={item}>{item}</Chip>
      ))}
      {rest > 0 && (
        <span className="text-xs text-tertiary-label" title={items.slice(max).join(", ")}>
          +{rest}
        </span>
      )}
    </span>
  );
}
