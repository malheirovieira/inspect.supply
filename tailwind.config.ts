import type { Config } from "tailwindcss";

// Visual Fluent 2 (Microsoft) — neutros e status de @fluentui/tokens, com a
// paleta de marca "Nuvem limpa azul" do Inspect Talent. Mesmos valores de
// app/globals.css. As escalas padrão do
// Tailwind (gray-*, green-*, red-*) são redirecionadas pra esses tons.
// Padrão visual v2 (docs/redesign/ESPECIFICACAO-AJUSTES-LAYOUT.md, 2026-10-10).
const label = "#0a0a0a";
const secondaryLabel = "#4b5563";
const tertiaryLabel = "#616161";
const background = "#f5f7f7";
// Suavizado a pedido do usuário (2026-09-30) — mesmo valor de
// app/globals.css --separator: preto translúcido em vez de cinza sólido,
// pra todo contorno do sistema (inclusive gray-200/300 via Tailwind aqui
// embaixo) ficar mais leve.
const separator = "rgba(0, 0, 0, 0.08)";
const accent = "#2b5a92";
const accentHover = "#234b7a";
const accentDeep = "#133C55";
const accentSky = "#59A5D8";
const accentSurface = "#EAF4FF";
const red = "#dc2626"; // vermelho real do v2 (= --red)
const redText = "#dc2626";
const redSurface = "#fef2f2";
const green = "#107C10";
const greenText = "#0E700E";
const greenSurface = "#F1FAF1";
// v2: atenção = vermelho (sem laranja). Mesmos valores de --orange* no CSS.
const yellow = red;
const yellowSurface = redSurface;
const secondaryLabel2 = "#707070";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    // Rampa tipográfica Fluent 2 (substitui a do Tailwind).
    fontSize: {
      xs: ["12px", { lineHeight: "16px" }],  // Caption 1
      sm: ["14px", { lineHeight: "20px" }],  // Body 1
      base: ["14px", { lineHeight: "20px" }],
      lg: ["16px", { lineHeight: "22px" }],  // Subtitle 2
      xl: ["20px", { lineHeight: "28px" }],  // Subtitle 1
      "2xl": ["20px", { lineHeight: "28px" }],
      "3xl": ["28px", { lineHeight: "36px" }], // Title 2
      "4xl": ["28px", { lineHeight: "36px" }],
    },
    extend: {
      colors: {
        label,
        "secondary-label": secondaryLabel,
        "tertiary-label": tertiaryLabel,
        background,
        separator,
        ink: label,
        primary: label,
        // D11 (docs/DESIGN_SYSTEM.md): fundo de página — quase-branco
        // azulado, contra o qual os painéis brancos se destacam. Mesmo valor
        // de --surface-page/--background em app/globals.css.
        page: "var(--surface-page)",
        accent: { DEFAULT: accent, hover: accentHover, deep: accentDeep, sky: accentSky, surface: accentSurface },
        success: { DEFAULT: greenText, surface: greenSurface },
        danger: { DEFAULT: redText, surface: redSurface },
        attention: { DEFAULT: yellow, surface: yellowSurface },
        confirm: { DEFAULT: green, hover: green },
        cancel: { DEFAULT: red, hover: red },
        gray: {
          50: background, 100: background, 200: separator, 300: separator,
          400: secondaryLabel2, 500: tertiaryLabel, 600: tertiaryLabel,
          700: secondaryLabel, 800: label, 900: label,
        },
        green: {
          50: greenSurface, 200: greenSurface, surface: greenSurface,
          400: green, 600: green, 700: green,
          // green-800/900 eram, historicamente, o preto da marca.
          800: label, 900: label,
        },
        red: { 50: redSurface, 100: redSurface, 200: redSurface, 500: red, 600: red, 700: red },
        // D1 do design system (docs/DESIGN_SYSTEM.md, 2026-10-05): a escala
        // `neutral` do Tailwind (usada na Início, menu lateral e telas de
        // login) passa a ser a MESMA dos tokens Fluent — antes eram dois
        // cinzas diferentes (#737373 × #616161). Valores sólidos (não
        // rgba) pra os modificadores de opacidade (`/70`) continuarem
        // funcionando.
        neutral: {
          50: background,      // --background
          100: "#F5F5F5",      // --background-hover (Fluent Background3)
          200: "#E0E0E0",      // --background-pressed (Fluent Stroke2)
          300: "#D1D1D1",      // Fluent Stroke1
          400: secondaryLabel2, // --quaternary-label (#707070)
          500: tertiaryLabel,  // --tertiary-label (#616161)
          600: secondaryLabel, // --secondary-label (#424242)
          700: secondaryLabel,
          800: label,          // --label (#242424)
          900: label,
          950: label,
        },
      },
      // Margens da página (v2 rev. 2, seção 2.8) = --page-pad-* do CSS. Para
      // casos fora da .fin-content (ex.: px-page-x numa barra presa ao rodapé).
      spacing: {
        "page-top": "var(--page-pad-top)",
        "page-x": "var(--page-pad-x)",
        "page-bottom": "var(--page-pad-bottom)",
        "page-gap": "var(--page-gap)",
      },
      borderRadius: {
        sm: "2px",
        md: "4px",
        lg: "8px",
        xl: "8px",
        // D7: raio de card/painel/diálogo = --radius-lg do CSS (14px no v2) — o
        // mesmo do <Card>. Usar `rounded-card` em todo card escrito em
        // Tailwind (rounded-lg/xl continuam 8px, pra itens menores).
        card: "var(--radius-lg)",
      },
      boxShadow: {
        sm: "0 0 2px rgba(0,0,0,0.12), 0 2px 4px rgba(0,0,0,0.14)",
        DEFAULT: "0 0 2px rgba(0,0,0,0.12), 0 2px 4px rgba(0,0,0,0.14)",
        md: "0 0 2px rgba(0,0,0,0.12), 0 4px 8px rgba(0,0,0,0.14)",
        lg: "0 0 2px rgba(0,0,0,0.12), 0 8px 16px rgba(0,0,0,0.14)",
        hover: "0 0 2px rgba(0,0,0,0.12), 0 4px 8px rgba(0,0,0,0.14)",
        focus: "inset 0 0 0 1px #fff, 0 0 0 2px #000",
        // D7: sombras de card = --shadow-sm / --shadow-hover do CSS (as do
        // <Card>; card clicável = .fin-card--interactive). `shadow-sm` acima
        // é a sombra Fluent mais forte — não usar em card.
        card: "var(--shadow-sm)",
        "card-hover": "var(--shadow-hover)",
      },
      fontFamily: {
        sans: [
          "Segoe UI",
          "Segoe UI Web (West European)",
          "-apple-system",
          "BlinkMacSystemFont",
          "Roboto",
          "Helvetica Neue",
          "sans-serif",
        ],
      },
      keyframes: {
        fadeIn: {
          from: { opacity: "0" },
          to: { opacity: "1" },
        },
      },
      animation: {
        "fade-in": "fadeIn 550ms cubic-bezier(0.22,1,0.36,1)",
      },
      transitionDuration: {
        "800": "800ms",
      },
      transitionTimingFunction: {
        spring: "cubic-bezier(0.34,1.56,0.64,1)",
        "out-soft": "cubic-bezier(0.16,1,0.3,1)",
      },
    },
  },
  plugins: [],
};

export default config;
