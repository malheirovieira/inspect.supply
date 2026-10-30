# Inspect Supply — instruções para o Claude

**Leia primeiro `docs/ESPECIFICACAO.md`** (produto, módulos, fases e o estado
atual) e, ao assumir o trabalho, `docs/PASSAGEM-2026-10-30.md`.

O Supply é o sistema de compras / supply chain da Inspect, construído sobre a
casca do **Inspect Talent** (repositório `malheirovieira/inspect.human`):
mesmo layout, mesmos padrões de tela e a mesma forma de trabalhar. Começa
interno (uma empresa) e vira produto depois — por isso já é multiempresa.

## Regras que valem sempre

- **Responder sempre em português (pt-BR).**
- Nome do sistema: **Supply** (na tela) / **Inspect Supply** (formal). Título
  da aba do navegador: "Página - Supply".
- **Git:**
  - `main` = produção; trabalhar em branch `feat/…`, `fix/…` por tema;
  - commitar só quando a usuária pedir, commits separados por tema
    (`Feat:` / `Style:` / `Fix:` / `Docs:`, em português);
  - merge/push para a `main` **só com confirmação explícita**;
  - nunca usar `--force`.
- **Banco (Supabase do Supply, projeto `dsjiuojsjaqwefmtbsyw`):**
  - SQL manual em `supabase/migrations/NNNN_*.sql`; **não** usar `prisma migrate`;
  - mostrar o SQL e esperar a aprovação antes de aplicar;
  - tabela nova leva RLS ligado + `revoke` de anon/authenticated na própria migration;
  - depois, atualizar `prisma/schema.prisma` e rodar `npx prisma generate`.
- **Multiempresa:** `companyId`, `userId` e `role` vêm só de
  `requireSession()` / `requireRole()` (`lib/session.ts`). Toda query filtra
  por `session.companyId`. Nunca aceitar esses valores do cliente.
- **Segredos:** nunca ler, exibir nem commitar o `.env.local`. A usuária
  preenche a chave secreta e a senha do banco; nunca pedir que mande no chat.
- **Cor:** só variáveis CSS / tokens do Tailwind (`app/globals.css`), nunca
  hex no código. O visual é o da casca nova do Talent (menu superior).
- **Validar toda entrega:**
  - `npx tsc --noEmit -p .` limpo;
  - `npm test` passando;
  - `npm run build` passando;
  - no navegador: `npx tailwindcss -i app/globals.css -o .next/static/css/fixture.css`
    e `npm run check:browser` (Chrome local, sem banco); com banco, testar a
    tela de verdade em `npm run dev` (porta 3100).
- **Em pedido com "[DECISÃO]" ou "pare e pergunte":** investigar, mostrar o
  que encontrou e perguntar, com uma recomendação.

## Casca (vinda do Talent)

- Moldura em `components/layout/AppShell.tsx`: barra do topo (nome da
  empresa · busca) e barra de módulos (`TopNav`) com a foto na ponta
  esquerda e janelas abertas · Ajuda · sino na direita; no celular, gaveta.
- **Menu:** `lib/config/supplyModules.ts` (módulos, papéis, links) +
  `lib/config/soonFeatures.ts` (telas planejadas, selo "Em breve", janela
  "Em desenvolvimento" em `/em-breve/<slug>`). Montagem em
  `lib/navigation/railNavigation.ts`. **Tela nova = sai de `SOON_FEATURES` e
  entra nos `links` do módulo.**
- **Abas como janelas** (`TabWindows`, `WorkTabsProvider`, regras em
  `lib/navigation/tabWindows.ts`): cada tela é um iframe (`?__supply_tab=1`)
  que nunca recarrega ao mover/redimensionar; Alt+Q alterna; meia tela
  arrastando à borda; ponte `EmbeddedTabBridge` ↔ moldura pelo canal
  `supply:workspace:v1`. Supply News abre no login e só volta no próximo.
- **Padrões de tela** (copiados do Talent, em `components/ui/redesign/`):
  lista com `ListPage`/`FilterBar`/`ListFilterDialog` (Pesquisar · Ordenar ·
  Exibir · funil; abre sem dados até aplicar; filtros salvos por usuário em
  `saved_list_filters`, chaves permitidas em `lib/list/savedFilters.ts`);
  cadastro em janela `CadastroJanela`/`RecordDialog` (redimensiona, maximiza,
  confirma ao fechar com alteração); registro existente abre bloqueado
  (`EditLock`); selos `StatusBadge`; avisos `Alert`; `showShellNotice()`.
- Alteração não salva: `<form>` da página é vigiado; estado fora de form
  usa `useUnsavedChanges(dirty)`.
- Sair da conta: no Meu perfil (foto) e, no app desktop, no X da janela
  (evento `supply:desktop-sign-out`, que a `TopBar` escuta). O app desktop do
  Supply ainda não existe: será uma cópia do wrapper Electron do Talent
  (`C:\Users\Info\Documents\talent-desktop`) apontando para o endereço do
  Supply e disparando este evento.

## Papéis

`ADMIN` (Administrador: tudo + Parametrização), `BUYER` (Comprador:
cadastros, compras, recebimento, indicadores), `REQUESTER` (Requisitante:
requisições e aprovações). Quem aprova vem das **alçadas** (Fase 2), não de
um papel.
