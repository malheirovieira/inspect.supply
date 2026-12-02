import type { Metadata } from "next";
import { requireRole } from "@/lib/session";
import { isGated } from "@/lib/list/gate";
import { CONDITION_KEY } from "@/lib/list/conditions";
import { productConditions, toSearchParams } from "@/lib/requisicoes/productFilters";
import { canManageCatalog, listBusinessUnits, listProducts, type ProductFilters } from "@/services/requisicoesSetup";
import { ProductsList } from "@/components/requisicoes/setup/ProductsList";

export const metadata: Metadata = { title: "Produtos e serviços - Supply" };

// Estoque › Produtos e serviços. Lista fechada até a lupa; um produto aberto
// por ?editar=<id> é buscado mesmo com a lista fechada.
export default async function ProdutosPage({ searchParams }: { searchParams: Record<string, string | string[] | undefined> }) {
  const session = await requireRole(["ADMIN", "BUYER"]);
  const params = toSearchParams(searchParams);
  const status = params.get("status");
  const q = params.get("q") ?? "";
  const gate = isGated(true, status, [q, params.get(CONDITION_KEY)]);
  const filters: ProductFilters = { q, status: status === "ativos" || status === "inativos" ? status : "todos", conditions: productConditions(params) };
  const [units, canManage, listed] = await Promise.all([
    listBusinessUnits(session.companyId),
    canManageCatalog(session),
    gate ? Promise.resolve([]) : listProducts(session.companyId, filters),
  ]);
  const editing = params.get("editar");
  const uuid = /^[0-9a-f-]{36}$/i;
  const missing = editing && uuid.test(editing) && !listed.some((p) => p.id === editing);
  const extra = missing ? await listProducts(session.companyId, { status: "todos", id: editing }, 1) : [];
  return <ProductsList products={[...listed, ...extra]} units={units} gate={gate && extra.length === 0} canManage={canManage} />;
}
