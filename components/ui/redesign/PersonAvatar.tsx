import { cn } from "@/lib/utils";
import { initialsOf } from "@/lib/profile/userProfile";

// Avatar de pessoa (candidato/talento) do redesign: círculo cinza neutro
// com 2 iniciais. Decorativo — o nome sempre aparece ao lado.
export function PersonAvatar({ name, size = 36, className }: { name: string; size?: number; className?: string }) {
  return (
    <span aria-hidden className={cn("rx-avatar", className)} style={{ width: size, height: size, fontSize: Math.round(size * 0.36) }}>
      {initialsOf(name) || "?"}
    </span>
  );
}
