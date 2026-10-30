// Cabeçalho de página: H1 leve (30px/300) + subtítulo no conteúdo, com linha
// divisória embaixo (padrão visual v2, seção 2.3) e ações à direita. A
// trilha da barra do topo continua igual.
export function PageHeading({ title, subtitle, actions }: { title: string; subtitle?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="rx-page-heading">
      <div className="min-w-0">
        <h1 className="rx-page-heading__title">{title}</h1>
        {subtitle && <p className="rx-page-heading__subtitle">{subtitle}</p>}
      </div>
      {actions && <div className="rx-page-heading__actions">{actions}</div>}
    </div>
  );
}
