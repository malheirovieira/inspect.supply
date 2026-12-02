import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import "./supply-screens.css";

// Inter (300–700) em todo o sistema, carregada pelo próprio Next, sem CDN:
// --font-inter alimenta o login e a moldura (.shell-font).
const inter = Inter({ subsets: ["latin"], weight: ["300", "400", "500", "600", "700"], variable: "--font-inter", display: "swap" });

export const metadata: Metadata = {
  title: "Supply",
  description: "Compras, fornecedores, estoque e logística.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={inter.variable}>
      <body>{children}</body>
    </html>
  );
}
