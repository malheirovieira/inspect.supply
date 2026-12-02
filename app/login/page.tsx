import type { Metadata } from "next";
import SignInForm from "@/components/ui/sign-in-form";
import { SignupPrompt } from "@/components/auth/supply/SignupPrompt";
import { SupplyAuthLayout } from "@/components/auth/supply/SupplyAuthLayout";

export const metadata: Metadata = { title: "Entrar - Supply" };

export default function LoginPage() {
  return (
    <SupplyAuthLayout subtitle={<SignupPrompt />}>
      <SignInForm />
    </SupplyAuthLayout>
  );
}
