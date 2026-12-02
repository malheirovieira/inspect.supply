import type { ReactNode } from "react";
import { PageHeading } from "@/components/ui/redesign/PageHeading";
import { DataCard } from "@/components/ui/redesign/DataCard";
import { EmptyState } from "@/components/ui/EmptyState";
import { FunnelIcon } from "@/components/layout/shellIcons";
import { CadastroJanela, type CadastroJanelaConfig } from "./CadastroJanela";

// Moldura padrão das listas na casca nova (pedido de 2026-10-27: "todas as
// telas no padrão de Colaboradores"): título + subtítulo + ação principal,
// e UM cartão com a barra de filtros em cima (FilterBar com `gate`, que já
// traz Pesquisar · Ordenar · Exibir · funil · X · lupa) e a tabela embaixo.
// Enquanto nada foi pesquisado (gate), nada é listado: só o ícone e o aviso
// para filtrar (pedido de 2026-10-28, sem atalhos).

export function ListGateEmpty() {
  return (
    <EmptyState
      variant="inline"
      icon={FunnelIcon}
      title="Filtre para ver os dados"
      description="Preencha a pesquisa ou escolha os filtros e clique na lupa para carregar a lista."
    />
  );
}

export function ListPage({
  title,
  subtitle,
  actions,
  label,
  filters,
  gate,
  footer,
  replace,
  dialog,
  notice,
  children,
}: {
  title: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
  // Nome do cartão para leitores de tela ("Lista de vagas").
  label: string;
  filters?: ReactNode;
  // true = lista fechada: nada pesquisado ainda.
  gate?: boolean;
  footer?: ReactNode;
  // Formulário/painel aberto na própria tela: aparece no lugar do cartão
  // (padrão antigo; prefira `dialog`).
  replace?: ReactNode;
  // Cadastro/lançamento em janela por cima da lista (pedido de 2026-10-28):
  // a primeira tela fica só de consulta.
  dialog?: CadastroJanelaConfig;
  // Aviso entre o título e o cartão (ex.: falta permissão para a ação principal).
  notice?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="shell-list shell-list--std" data-list-page>
      <PageHeading title={title} subtitle={subtitle} actions={actions} />
      {notice && <div className="shell-list__notice">{notice}</div>}
      {dialog && <CadastroJanela {...dialog} />}
      {replace ? (
        <div className="shell-list__card shell-list__replace">{replace}</div>
      ) : (
      <div className="shell-list__card">
        <DataCard label={label} toolbar={filters} footer={gate ? undefined : footer}>
          {gate ? <ListGateEmpty /> : children}
        </DataCard>
      </div>
      )}
    </div>
  );
}
