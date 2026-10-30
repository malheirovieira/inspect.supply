// Título de tela planejada com o selo "Em breve" sempre colado (pedido de
// 2026-10-27): o título pode quebrar linha, mas a última palavra e o selo
// ficam juntos — o selo nunca cai sozinho na linha de baixo.
export function SoonTitle({ name }: { name: string }) {
  const cut = name.lastIndexOf(" ");
  const head = cut > 0 ? name.slice(0, cut + 1) : "";
  const last = cut > 0 ? name.slice(cut + 1) : name;
  return (
    <>
      {head}
      <span className="whitespace-nowrap">
        {last}
        <span className="shell-soon-tag">Em breve</span>
      </span>
    </>
  );
}
