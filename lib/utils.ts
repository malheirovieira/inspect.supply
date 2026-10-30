import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// Tokens de card do tailwind.config.ts (D7, docs/DESIGN_SYSTEM.md):
// `rounded-card`/`shadow-card` precisam ser reconhecidos como raio e sombra
// pra que um `rounded-card` passado por fora substitua o `rounded-lg` da
// base do componente (e vice-versa), em vez de as duas classes irem juntas.
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      borderRadius: ["card"],
    },
    classGroups: {
      shadow: [{ shadow: ["card", "card-hover"] }],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
