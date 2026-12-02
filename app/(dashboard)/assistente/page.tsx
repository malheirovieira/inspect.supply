import type { Metadata } from "next";
import { requireSession } from "@/lib/session";
import { AssistantView } from "@/components/assistente/AssistantView";

export const metadata: Metadata = { title: "Assistente IA - Supply" };

export default async function AssistentePage() {
  await requireSession();
  return <AssistantView />;
}
