import type { Metadata } from "next";
import "./globals.css";

// Fora da moldura (login, senha) a fonte é a do sistema; dentro dela, Geist
// (app/(dashboard)/layout.tsx).

export const metadata: Metadata = {
  title: "Supply",
  description: "Compras, requisições, cotações e pedidos de compra.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
