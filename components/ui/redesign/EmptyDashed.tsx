// Estado vazio compacto e tracejado (coluna de Kanban sem candidatos).
// O estado vazio de página continua sendo o EmptyState de components/ui.
export function EmptyDashed({ children = "Nenhum candidato" }: { children?: React.ReactNode }) {
  return <div className="rx-empty-dashed">{children}</div>;
}
