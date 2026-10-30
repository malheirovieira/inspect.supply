// Primitivos do shadcn/ui ficam em components/ui/shadcn/ (não direto em
// components/ui/) porque components/ui/Button.tsx e Card.tsx já existem — no
// Windows (sistema de arquivos sem diferenciar maiúsculas) button.tsx e
// Button.tsx seriam o mesmo arquivo. Este projeto não tem o tema do shadcn,
// então os tokens (primary, accent, input, ring...) viraram a paleta
// `neutral` nativa do Tailwind. Desde o padrão visual v2 (2026-10-10) as
// cores, o raio (10px) e o foco seguem os tokens do app/globals.css.
import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center whitespace-nowrap rounded-[var(--radius-control)] text-sm font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        default: "bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)]",
        destructive: "border border-[var(--red-border)] bg-white text-[var(--red)] hover:bg-[var(--red-surface)]",
        outline: "bg-[var(--control-bg)] text-[var(--label)] hover:bg-[var(--control-bg-hover)]",
        secondary: "bg-[var(--control-bg)] text-[var(--label)] hover:bg-[var(--control-bg-hover)]",
        ghost: "hover:bg-[var(--control-bg)] hover:text-[var(--label)]",
        link: "text-neutral-900 underline-offset-4 hover:underline",
      },
      size: {
        default: "h-[42px] px-4 py-2",
        sm: "h-[34px] px-3",
        lg: "h-11 px-8",
        icon: "h-10 w-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />;
  }
);
Button.displayName = "Button";

export { Button, buttonVariants };
