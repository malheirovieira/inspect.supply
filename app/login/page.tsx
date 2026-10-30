import type { Metadata } from "next";
import SignInForm from "@/components/ui/sign-in-form";
import { SupplyAuthLayout } from "@/components/auth/supply/SupplyAuthLayout";

export const metadata: Metadata = { title: "Entrar - Supply" };

export default function LoginPage() {
  return (
    <SupplyAuthLayout>
      <SignInForm />
    </SupplyAuthLayout>
  );
}
