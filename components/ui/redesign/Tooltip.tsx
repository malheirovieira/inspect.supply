// Tooltip do redesenho (docs/redesign/02-especificacao-e-roadmap.md, seção
// 1.1; Fase 0): nome curto ao lado de um controle — aparece no hover e no
// foco pelo teclado (:focus-visible), à direita (trilho de ícones) ou embaixo.
// Só CSS (.rx-tooltip em app/globals.css), sem dependência nova.
//
// O texto é visual: fica aria-hidden, então o controle dentro PRECISA ter o
// próprio nome acessível (aria-label ou texto), igual ao rótulo do tooltip.
export function Tooltip({
  label,
  side = "right",
  children,
}: {
  label: string;
  side?: "right" | "bottom";
  children: React.ReactNode;
}) {
  return (
    <span className="rx-tooltip-host">
      {children}
      <span className="rx-tooltip" data-side={side} aria-hidden="true">
        {label}
      </span>
    </span>
  );
}
