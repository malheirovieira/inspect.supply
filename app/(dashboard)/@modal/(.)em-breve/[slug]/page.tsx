import { SoonDialog } from "@/components/layout/SoonDialog";
import { FullPageRedirect } from "@/components/layout/FullPageRedirect";
import { requireSession } from "@/lib/session";
import { findSoonFeature } from "@/lib/config/soonFeatures";
import { RAIL_MODULES } from "@/lib/config/supplyModules";

// Tela planejada clicada no menu: janela "Em desenvolvimento" sobre a tela
// atual (a tela de baixo e a aba aberta não mudam).
export default async function EmBreveModal({ params }: { params: Promise<{ slug: string }> }) {
  const session = await requireSession();
  const { slug } = await params;
  const feature = findSoonFeature(slug);
  if (!feature || !feature.roles.includes(session.role)) return <FullPageRedirect href={`/em-breve/${slug}`} />;
  const module = RAIL_MODULES.find((m) => m.id === feature.rail)?.name ?? "";
  return <SoonDialog key={slug} name={feature.name} description={feature.description} module={module} />;
}
