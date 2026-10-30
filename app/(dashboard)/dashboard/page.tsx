import type { Metadata } from "next";
import { requireSession } from "@/lib/session";
import { HomeBlank } from "@/components/inicio/HomeBlank";

export const metadata: Metadata = { title: "Início - Supply" };

export default async function DashboardPage() {
  await requireSession();
  return <HomeBlank />;
}
