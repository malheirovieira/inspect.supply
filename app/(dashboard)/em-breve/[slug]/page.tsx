import { notFound, redirect } from "next/navigation";
import { SoonDialog } from "@/components/layout/SoonDialog";
import { requireSession } from "@/lib/session";
import { findSoonFeature } from "@/lib/config/soonFeatures";
import { RAIL_MODULES } from "@/lib/config/supplyModules";

// Tela planejada aberta por URL direta ou recarga: o mesmo aviso "Em
// desenvolvimento" da janela, na página. Só para quem vê a tela no menu.
export default async function EmBrevePage({ params }: { params: Promise<{ slug: string }> }) {
  const session = await requireSession();
  const { slug } = await params;
  const feature = findSoonFeature(slug);
  if (!feature) notFound();
  if (!feature.roles.includes(session.role)) redirect("/dashboard");
  const module = RAIL_MODULES.find((m) => m.id === feature.rail)?.name ?? "";
  return (
    <div className="fin-content">
      <SoonDialog variant="page" name={feature.name} description={feature.description} module={module} />
    </div>
  );
}

export const metadata = { title: "Em desenvolvimento - Supply" };
