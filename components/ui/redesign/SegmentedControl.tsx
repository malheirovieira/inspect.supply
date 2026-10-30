"use client";

import Link from "next/link";
import { cn } from "@/lib/utils";

export type SegmentedOption = { value: string; label: string; href?: string; icon?: React.ReactNode };

// Controle segmentado (padrão visual v2, seção 2.5): trilho cinza com raio
// 12px; a opção ativa fica preta com texto branco nas duas aparências
// ("soft" e "solid" ficaram iguais — o nome continua por compatibilidade).
// Com `href` vira navegação (aria-current); sem `href`, botões de
// alternância (aria-pressed) que chamam onChange.
export function SegmentedControl({
  options,
  value,
  onChange,
  appearance = "soft",
  ariaLabel,
  className,
}: {
  options: SegmentedOption[];
  value: string;
  onChange?: (value: string) => void;
  appearance?: "soft" | "solid";
  ariaLabel: string;
  className?: string;
}) {
  return (
    <div role="group" aria-label={ariaLabel} className={cn("rx-segmented", `rx-segmented--${appearance}`, className)}>
      {options.map((option) => {
        const active = option.value === value;
        if (option.href) {
          return (
            <Link
              key={option.value}
              href={option.href}
              className="rx-segmented__option"
              aria-current={active ? "page" : undefined}
              data-segment={option.value}
            >
              {option.icon}
              {option.label}
            </Link>
          );
        }
        return (
          <button
            key={option.value}
            type="button"
            className="rx-segmented__option"
            aria-pressed={active}
            onClick={() => onChange?.(option.value)}
            data-segment={option.value}
          >
            {option.icon}
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
