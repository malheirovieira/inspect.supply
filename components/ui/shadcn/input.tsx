// Ver comentário em ./button.tsx sobre a pasta e os tokens.
import * as React from "react";

import { cn } from "@/lib/utils";

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {}

const Input = React.forwardRef<HTMLInputElement, InputProps>(({ className, type, ...props }, ref) => {
  return (
    <input
      type={type}
      className={cn(
        "flex h-[42px] w-full rounded-[var(--radius-control)] border border-transparent bg-[var(--field-bg)] px-3.5 py-2 text-sm text-[var(--label)] transition-colors file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-neutral-950 placeholder:text-[var(--field-placeholder)] hover:bg-[var(--field-bg-hover)] focus-visible:border-[var(--accent)] focus-visible:bg-white focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[var(--focus-halo)] disabled:cursor-not-allowed disabled:opacity-50",
        className
      )}
      ref={ref}
      {...props}
    />
  );
});
Input.displayName = "Input";

export { Input };
