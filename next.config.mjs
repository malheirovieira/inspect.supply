/** @type {import('next').NextConfig} */
const nextConfig = {
  // Permite acessar o servidor de dev por IP da rede local (apresentações,
  // testes em outro dispositivo) — sem isso o Next bloqueia os assets
  // estáticos (_next/*) vindos de uma origem diferente de localhost e a
  // página nunca hidrata (os formulários ficam sem funcionar).
  allowedDevOrigins: ["192.168.2.104", "192.168.2.166"],
  experimental: {
    // unpdf (extração de texto do currículo, lib/ai/extract.ts) traz o
    // pdf.js inteiro com import dinâmico — carregado direto do node_modules
    // no servidor em vez de passar pelo bundler do Next.
    serverComponentsExternalPackages: ["unpdf"],
    // Server Actions aceitam só 1MB por padrão — currículos (até 5MB,
    // lib/resumes/files.ts) e logo da empresa (até 2MB) sobem por Server
    // Action. 6MB = maior arquivo aceito + folga do multipart.
    serverActions: { bodySizeLimit: "6mb" },
    // Base de conhecimento da Maju (lida com fs em tempo de execução por
    // lib/maju/tools/informativas/explicarTalent.ts) — sem isto os .md não
    // entram no pacote da função na Vercel.
    outputFileTracingIncludes: { "/api/maju/chat": ["./docs/maju/conhecimento/**/*.md"] },
  },
};

export default nextConfig;
