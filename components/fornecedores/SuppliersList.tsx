"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { PlusIcon } from "@/components/layout/shellIcons";
import { EmptyState } from "@/components/ui/EmptyState";
import { FilterBar } from "@/components/ui/redesign/FilterBar";
import { ListPage } from "@/components/ui/redesign/ListPage";
import { isGated } from "@/lib/list/gate";
import { CONDITION_KEY } from "@/lib/list/conditions";
import { SUPPLIER_FORM, SUPPLIER_LIST_CONTENT as LIST } from "@/lib/content/supplyContent";
import { SupplierWizard } from "./SupplierWizard";

// Lista de fornecedores (docs/supply-design/telas/Fornecedores.dc.html), no
// padrão das listas: abre sem dados até a lupa. Ainda sem banco (Fase 1): a
// lupa não encontra nada e o cadastro não grava.
export function SuppliersList() {
  const params = useSearchParams();
  const [creating, setCreating] = useState(false);
  const gate = isGated(true, params.get("status"), [params.get("q"), params.get("ordem"), params.get(CONDITION_KEY)]);

  return (
    <ListPage
      title={LIST.title}
      subtitle={LIST.subtitle}
      label="Lista de fornecedores"
      gate={gate}
      actions={
        <button type="button" className="shell-btn shell-btn--primary supply-btn" onClick={() => setCreating(true)} data-new-record>
          <PlusIcon size={14} strokeWidth={2} />{LIST.newLabel}
        </button>
      }
      filters={
        <FilterBar
          gate
          title="Fornecedores"
          searchPlaceholder={LIST.searchPlaceholder}
          sort={{ key: "ordem", options: [...LIST.sort] }}
          display={{ key: "status", options: LIST.display.map((option) => ({ ...option })) }}
          fields={[...LIST.filterFields]}
          screen="fornecedores"
        />
      }
      dialog={creating ? { title: SUPPLIER_FORM.title, onClose: () => setCreating(false), content: <SupplierWizard /> } : undefined}
    >
      <EmptyState variant="inline" title={LIST.noResultsTitle} description={LIST.noResultsText} />
    </ListPage>
  );
}
