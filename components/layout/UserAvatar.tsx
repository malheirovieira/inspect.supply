import { cn } from "@/lib/utils";
import { initialsOf } from "@/lib/profile/userProfile";

// Avatar do usuário: a foto do perfil quando existe; senão, as iniciais do
// nome sobre o rosa da marca (padrão v2 rev. 2, igual ao menu lateral).
export function UserAvatar({ name, src, className }: { name: string; src: string | null; className?: string }) {
  if (src) {
    return (
      // Foto vem do bucket público do Supabase — <img> simples, sem o
      // otimizador do next/image (que exigiria liberar o domínio).
      <img src={src} alt="" className={cn("shrink-0 rounded-full object-cover", className)} />
    );
  }
  return (
    <span
      aria-hidden
      className={cn("grid shrink-0 place-items-center rounded-full bg-[var(--brand-pink)] font-semibold text-[var(--label)]", className)}
    >
      {initialsOf(name) || "?"}
    </span>
  );
}
