// Textos de exemplo do design (docs/supply-design/): tudo que é placeholder
// mora aqui para trocar sem mexer nas telas. Menus e módulos ficam em
// lib/config/supplyModules.ts e soonFeatures.ts; os cards do Supply News em
// lib/novidades/releaseNotes.ts.
import { soonHref } from "@/lib/config/soonFeatures";

// Tela de entrada.
export const LOGIN_CONTENT = {
  signupPrompt: "Novo usuário do Supply?",
  signupLabel: "Cadastre-se agora",
  signupNotice: "O cadastro é feito pelo administrador da sua empresa.",
  identifierLabel: "E-mail ou telefone",
  phoneNotice: "Por enquanto, entre com o e-mail da sua conta.",
  copyright: "Supply Corporation © 2026",
  // href "#": as páginas legais ainda não existem.
  footerLinks: [
    { label: "Contrato do Usuário", href: "#" },
    { label: "Política de Privacidade do Supply", href: "#" },
    { label: "Diretrizes da Comunidade", href: "#" },
    { label: "Política de Cookies", href: "#" },
    { label: "Política de Direitos Autorais", href: "#" },
    { label: "Enviar feedback", href: "#" },
  ],
} as const;

// Supply News.
export const NEWS_CONTENT = {
  subtitle: "Atualizações do Supply, conteúdos e benefícios para a cadeia de suprimentos",
  filters: [
    { id: "tudo", label: "Tudo" },
    { id: "atualizacoes", label: "Atualizações do Supply" },
    { id: "conteudos", label: "Conteúdos para Supply Chain" },
    { id: "beneficios", label: "Benefícios" },
  ],
  banner: {
    kicker: "Destaque",
    title: "Painel de suprimentos: tudo num só lugar",
    text: "Pedidos, entregas, estoque e prazos de fornecedores num só lugar.",
    cta: "Abrir o painel",
    href: soonHref("indicadores"),
  },
  updatesTitle: "Atualizações do Supply",
  // Selo dos blocos abaixo, que ainda não vêm de dados reais: tirar junto
  // com o exemplo quando o bloco for ligado ao banco.
  exampleLabel: "Dados de exemplo",
  management: {
    title: "Sua gestão",
    pendingTitle: "Pendências de hoje",
    pendingAllLabel: "Ver todas as pendências ›",
    pendingAllHref: "/compras/aprovacoes",
    pending: [
      { id: "aprovacoes", title: "Requisições para aprovar", detail: "Aguardando a sua decisão", count: 3, tone: "danger", href: "/compras/aprovacoes" },
      { id: "cotacoes", title: "Cotações em aberto", detail: "Propostas de fornecedores a comparar", count: 2, tone: "accent", href: soonHref("cotacoes") },
      { id: "recebimento", title: "Entregas previstas", detail: "Pedidos a receber esta semana", count: 5, tone: "muted", href: "/logistica/recebimento" },
    ],
    agendaTitle: "Agenda",
    agendaFree: "Livre",
    agendaLabel: "Abrir a agenda",
    agendaHref: "/agenda",
  },
  insights: {
    title: "Insights do mês",
    kpis: [
      { id: "servico", label: "Nível de serviço", value: "96%", delta: "+2 pontos no mês", tone: "good", series: [88, 90, 89, 92, 93, 94, 96] },
      { id: "giro", label: "Giro de estoque", value: "4,2", delta: "Estável no mês", tone: "neutral", series: [4.1, 4.3, 4.0, 4.2, 4.1, 4.3, 4.2] },
      { id: "ruptura", label: "Ruptura de itens", value: "1,8%", delta: "-0,4 ponto no mês", tone: "good", series: [3.1, 2.9, 2.8, 2.5, 2.4, 2.2, 1.8] },
      { id: "prazo", label: "Prazo médio de entrega", value: "12 dias", delta: "+1 dia no mês", tone: "bad", series: [9, 10, 10, 11, 10, 11, 12] },
    ],
    insightLead: "Prazo de entrega subindo: ",
    insightText: "o prazo médio aumentou nos últimos três meses. Vale rever os fornecedores com mais atrasos.",
    insightCta: "Ver desempenho",
    insightHref: soonHref("desempenho-fornecedores"),
  },
  benefits: {
    title: "Benefícios para sua equipe",
    subtitle: "Condições exclusivas das empresas parceiras da Inspect",
    items: [
      { id: "frete", category: "Logística", name: "Parceiro de frete", description: "Condições especiais para contratar transporte.", badge: "Exemplo" },
      { id: "certificado", category: "Fiscal", name: "Certificado digital", description: "Desconto na emissão para a sua empresa.", badge: "Exemplo" },
      { id: "seguro", category: "Seguros", name: "Seguro de carga", description: "Cobertura para mercadorias em trânsito.", badge: "Exemplo" },
      { id: "embalagens", category: "Insumos", name: "Embalagens", description: "Preços negociados para compras recorrentes.", badge: "Exemplo" },
    ],
  },
  articles: {
    title: "Conteúdos para Supply Chain",
    moreLabel: "Ver todos ›",
    lessLabel: "Ver menos",
    items: [
      { id: "curva-abc", kicker: "Estoque · 5 min", title: "Curva ABC na prática", body: "Como priorizar os itens que mais pesam no custo do estoque." },
      { id: "homologacao", kicker: "Fornecedores · 6 min", title: "Como homologar fornecedores", body: "Critérios simples para avaliar prazo, qualidade e custo." },
      { id: "lead-time", kicker: "Planejamento · 4 min", title: "Reduzindo o lead time", body: "Onde estão os atrasos entre o pedido e o recebimento." },
      { id: "cotacao", kicker: "Compras · 5 min", title: "Cotação que compara o custo total", body: "Por que o menor preço nem sempre é a melhor compra." },
      { id: "inventario", kicker: "Estoque · 7 min", title: "Inventário cíclico", body: "Conte um pouco por dia, sem parar a operação." },
      { id: "contingencia", kicker: "Gestão · 6 min", title: "Plano para itens críticos", body: "Como manter fornecedores alternativos prontos." },
      { id: "indicadores", kicker: "Gestão · 5 min", title: "Indicadores essenciais de suprimentos", body: "Quais números acompanhar toda semana." },
    ],
  },
  footerBrand: "Supply · by inspect",
  footerHelp: "Precisa de ajuda?",
  footerHelpLabel: "Central de ajuda",
} as const;

// Agenda. Datas em AAAA-MM-DD.
export type AgendaEvent = { date: string; text: string; kind: "event" | "holiday" };
export const AGENDA_CONTENT = {
  searchPlaceholder: "Pedido, fornecedor ou compromisso",
  newDateLabel: "Nova data",
  newDateNotice: "O cadastro de datas chega em breve.",
  weekdays: ["DOM", "SEG", "TER", "QUA", "QUI", "SEX", "SÁB"],
  events: [
    { date: "2026-10-12", text: "Feriado", kind: "holiday" },
    { date: "2026-10-14", text: "09:00 Recebimento", kind: "event" },
    { date: "2026-10-14", text: "11:30 Inventário", kind: "event" },
    { date: "2026-10-14", text: "16:30 Reunião fornecedor", kind: "event" },
  ] satisfies AgendaEvent[],
} as const;

// Assistente de IA.
export const ASSISTANT_CONTENT = {
  name: "Sia",
  role: "IA do Supply",
  newChat: "Nova conversa",
  historyHint: "As conversas com a Sia aparecem aqui.",
  greeting: "Oi! Eu sou a Sia, a assistente de IA do Supply. Posso consultar pedidos e fornecedores, explicar o sistema e preparar mudanças para você confirmar.",
  suggestions: ["O que você consegue fazer?", "Como eu crio um pedido de compra?", "Como funciona a aprovação de cotações?"],
  placeholder: "Mensagem para a Sia",
  disclaimer: "Não escreva dados pessoais (nome completo, CPF, telefone, endereço). A Sia pode errar. Revise antes de decidir, tá?",
  offlineNotice: "A Sia ainda não está conectada.",
} as const;

// Fornecedores: lista.
export const SUPPLIER_LIST_CONTENT = {
  title: "Fornecedores",
  subtitle: "5 fornecedores · 5 ativos",
  newLabel: "Cadastrar fornecedor",
  searchPlaceholder: "Nome, e-mail, CNPJ, categoria ou cidade",
  sort: [
    { value: "", label: "Nome (A–Z)" },
    { value: "nome-desc", label: "Nome (Z–A)" },
  ],
  display: [
    { value: "", label: "Todos", count: 5 },
    { value: "ativos", label: "Ativos", count: 5 },
  ],
  filterFields: [
    { value: "nome", label: "Nome" },
    { value: "cnpj", label: "CNPJ" },
    { value: "categoria", label: "Categoria" },
    { value: "cidade", label: "Cidade" },
  ],
  noResultsTitle: "Nenhum fornecedor encontrado",
  noResultsText: "Os fornecedores cadastrados aparecem aqui.",
} as const;

// Fornecedores: cadastro em etapas. Campo novo = uma linha em `fields`; o
// total de obrigatórios no rodapé é a soma de `required` das etapas.
export type SupplierField = {
  id: string; label: string; required?: boolean; placeholder?: string; wide?: boolean;
  format?: "cnpj"; options?: readonly string[];
};
export type SupplierGroup = { title: string; fields: readonly SupplierField[] };
export type SupplierStep = { id: string; title: string; hint: string; required: number; groups: readonly SupplierGroup[] };

export const SUPPLIER_FORM = {
  title: "Cadastrar fornecedor",
  later: { title: "Fica para depois, no perfil", items: ["Endereço principal", "Contatos adicionais", "Banco / pagamento", "Certificações"] },
  logoHint: "Logo · adicione no perfil",
  moreDetails: {
    label: "Mais detalhes · opcional",
    hint: "(prazo médio de entrega, certificações)",
    fields: [{ id: "prazoMedio", label: "Prazo médio de entrega" }, { id: "certificacoes", label: "Certificações" }],
  },
  pendingStep: "Os campos desta etapa ainda não foram definidos.",
  reviewEmpty: "Nenhum campo preenchido ainda.",
  saveNotice: "O cadastro será gravado quando a Fase 1 ligar esta tela ao banco.",
  steps: [
    {
      id: "identificacao", title: "Identificação", hint: "4 obrigatórios", required: 4,
      groups: [
        {
          title: "Dados da empresa",
          fields: [
            { id: "razaoSocial", label: "Razão social", required: true, wide: true },
            { id: "cnpj", label: "CNPJ", required: true, placeholder: "00.000.000/0000-00", format: "cnpj" },
            { id: "tipo", label: "Tipo", required: true, options: ["Fabricante", "Distribuidor", "Prestador de serviço"] },
            { id: "nomeFantasia", label: "Nome fantasia" },
            { id: "inscricaoEstadual", label: "Inscrição estadual" },
            { id: "cidadeUf", label: "Cidade/UF", placeholder: "Cidade/UF da sede", wide: true },
          ],
        },
        {
          title: "Classificação",
          fields: [
            { id: "categoria", label: "Categoria principal", required: true, options: ["Matéria-prima", "Embalagens", "Serviços", "Transporte"] },
            { id: "porte", label: "Porte", options: ["Pequeno", "Médio", "Grande"] },
          ],
        },
      ],
    },
    { id: "contato", title: "Contato e documentos", hint: "2 obrigatórios", required: 2, groups: [] },
    { id: "comercial", title: "Condições comerciais", hint: "4 obrigatórios", required: 4, groups: [] },
    { id: "revisao", title: "Revisão", hint: "Confira e cadastre", required: 0, groups: [] },
  ] satisfies SupplierStep[],
} as const;
