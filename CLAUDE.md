# Inspect Supply — instruções para o Claude

## Produto

O **SUPPLY** é o sistema de compras da **EngeBag**: um app desktop em C# (WPF, pasta
`dotnet/`) que fala com uma API ASP.NET Core e substitui a versão web (Next.js).
Atende Compras, Estoque, Logística, Recebimento, Cadastros e Relatórios; **não tem
produção nem entrada de notas fiscais**. A interface segue o pacote `docs/design/`
(vale nesta ordem: `LEIA-ME.md` > `prototipo/*.dc.html` > `ESPECIFICACAO-UI.md`).
As Requisições (reconstrução do sistema PHP) já funcionam e ficam ligadas aos menus
Solicitação de compra, Aprovação de pedidos, Pedido de compra e Conferência física, além das consultas
Pedidos pendentes, Pedidos recusados e Acompanhamento de entregas.

## Documentos de referência

| O quê | Onde |
| --- | --- |
| Análise do sistema PHP e plano das Requisições | `docs/docs/requisicoes-plano.md` |
| Código PHP legado (senhas trocadas por `***`) | `docs/legado/requisicao/` |
| Design do app desktop (vale este) | `docs/design/` (`LEIA-ME.md`, `prototipo/*.dc.html`, `ESPECIFICACAO-UI.md`, tokens e ícones) |
| Design antigo da versão web | `docs/supply-design/` (`README.md`, `telas/*.dc.html`, `canvas.json`) |
| Design system herdado do Talent | `components/ui/redesign/` e `app/globals.css` |

## Regras fixas

- **Responder sempre em português (pt-BR).**
- **Segredos:** nunca colocar senha, chave ou token no código, nos testes ou nos
  docs; tudo vem de variável de ambiente (`.env.local`; modelo em `.env.example`).
  Nunca ler, exibir nem commitar o `.env.local`, e nunca pedir segredo no chat.
- **Toda ação valida no servidor** (Server Action ou Route Handler), nesta ordem:
  1. quem é o usuário: `requireSession()` / `requireRole()` de `lib/session.ts`;
  2. se ele tem permissão para aquela ação naquele registro (papel, dono, setor);
  3. se o status atual do registro permite a ação: a regra de transição mora numa
     função pura testada, e o `UPDATE` repete o status esperado no `WHERE`.
  Nada disso confia em valor vindo do cliente.
- **Multiempresa:** `companyId`, `userId` e `role` vêm só da sessão. Toda query
  filtra por `session.companyId`. Mudança de status grava o histórico (quem,
  quando, o quê) na mesma transação.
- **Código em `docs/legado/` é só referência:** não executar, não copiar, não
  importar. Ele serve para entender as regras; o comportamento novo é o da
  especificação.
- **Git:** `main` = produção; trabalhar em branch `feat/…` ou `fix/…`. Commitar só
  quando a usuária pedir, separado por tema (`Feat:` / `Fix:` / `Style:` / `Docs:`,
  em português). Push e merge na `main` só com confirmação explícita. Nunca `--force`.
- **Banco:** SQL manual em `supabase/migrations/NNNN_*.sql` (nunca `prisma migrate`).
  Mostrar o SQL e esperar aprovação antes de aplicar. Tabela nova leva RLS ligado
  e `revoke` de anon/authenticated na própria migration; depois, atualizar
  `prisma/schema.prisma` e rodar `npx prisma generate`.
- **Em pedido com "[DECISÃO]" ou "pare e pergunte":** investigar, mostrar o que
  encontrou e perguntar, com uma recomendação.

## Stack

- Next.js 14 (App Router) · React 18 · TypeScript estrito.
- Supabase: Auth (login, senha, recuperação por link) e Postgres (região São Paulo,
  projeto `dsjiuojsjaqwefmtbsyw`). Storage disponível para arquivos.
- Prisma 7 (`prisma/schema.prisma`, adaptador `pg`) como ORM; o acesso é só pelo
  servidor (RLS ligado e sem políticas).
- Tailwind + variáveis CSS · Radix (menu) · lucide-react · zod (validação).
- Vitest (testes) · Chrome headless (verificação visual) · deploy na Vercel.
- Já instalado e ainda sem uso no Supply: `resend` (e-mail). `pdf-lib` gera o PDF da requisição.

## Comandos

| Para | Comando |
| --- | --- |
| Rodar (porta 3100) | `npm run dev` |
| Tipos | `npx tsc --noEmit -p .` |
| Testes | `npm test` (Vitest, projeto `unit`) |
| Build | `npm run build` |
| Janelas e abas no navegador, sem banco | `npx tailwindcss -i app/globals.css -o .next/static/css/fixture.css` e `npm run check:browser` |
| Telas contra o design, sem banco | `npm run check:design` (fotos a 1440px, medidas da moldura, cliques) |
| Cliente Prisma | `npx prisma generate` |
| Migration | SQL em `supabase/migrations/`, aplicado no SQL Editor do Supabase após aprovação |
| Primeira empresa e admin | `npm run first-admin -- --empresa "…" --nome "…" --email …` |

Toda entrega: `tsc` limpo, `npm test` e `npm run build` passando e, ao mexer em
tela, `check:browser` e `check:design`. Com banco, testar a tela de verdade em `npm run dev`.

## Estrutura

- `app/(dashboard)/<rota>/page.tsx`: telas logadas (Server Components que chamam
  `requireSession`/`requireRole`); `actions.ts` ao lado com as Server Actions.
- `app/login`, `app/recuperar-senha`, `app/trocar-senha`, `app/auth/*`: entrada.
- `components/<módulo>/`: componentes de tela; `components/ui/redesign/`: padrões.
- `lib/`: regras puras e testáveis (`lib/<módulo>/*.ts`) e configuração (`lib/config`).
- `services/`: consultas ao banco usadas pelas telas.
- `lib/content/supplyContent.ts`: textos de exemplo e placeholders.
- `tests/unit/*.test.ts` (Vitest) e `tests/browser/` (fixtures do Chrome).
- `middleware.ts`: só renova a sessão do Supabase e repassa o caminho; não decide acesso.

## Convenções de código

- Regra de negócio em função pura em `lib/`, com teste em `tests/unit/`; a tela e a
  action só chamam a regra.
- Server Action valida a entrada com zod, aplica as três checagens das regras fixas
  e devolve `{ ok }` ou `{ error }` com mensagem em português; nunca expõe erro técnico.
- Comentários e textos de tela em português; nomes de código em inglês, seguindo o
  arquivo vizinho.
- Cor só por variável CSS ou token (`app/globals.css`), nunca hex em componente.
  Ajustes de medida do design ficam em `app/supply-screens.css`.
- Textos de exemplo ficam em `lib/content/supplyContent.ts`, nunca soltos na tela.
- Acessibilidade: botões reais, `label` em todo campo e `aria-label` em botão só de ícone.

## Padrões de tela (design)

- **Moldura** (`components/layout/AppShell.tsx`): barra do topo de 62px (empresa ·
  busca Ctrl K) e barra de módulos de 48px (logo S/foto · módulos com dropdown ·
  janelas · Ajuda · sino). Telas abrem como **abas em janelas** (36px de abas + 40px de
  barra com voltar · recarregar · trilha), cada uma em iframe (`?__supply_tab=1`).
- **Menu:** `lib/config/supplyModules.ts` (módulos, papéis e links) e
  `lib/config/soonFeatures.ts` (telas "Em breve"). Tela nova sai de `SOON_FEATURES`
  e entra nos `links` do módulo. Módulos: Início · Agenda · Assistente IA | Gestão ·
  Fornecedores · Compras · Estoque · Logística | Parametrização.
- **Lista:** `ListPage` + `FilterBar gate` (Pesquisar · Ordenar · Exibir · funil · X ·
  lupa). Abre sem dados até a lupa; filtros salvos por usuário (chaves em
  `lib/list/savedFilters.ts`). Exemplo: `components/fornecedores/SuppliersList.tsx`.
- **Cadastro em janela:** `CadastroJanela`/`RecordDialog` (arrasta, redimensiona,
  maximiza e confirma ao fechar com alteração). As etapas seguem
  `components/fornecedores/SupplierWizard.tsx` (etapas à esquerda, contador de
  obrigatórios no rodapé).
- Selo de status `StatusBadge`, aviso `Alert`, mensagem curta `showShellNotice()`,
  registro bloqueado `EditLock`, sino em `lib/notifications.ts`.
- **Tokens:** laranja `#E85A00` só em decoração e texto grande; botão `#CF4900`;
  link e texto pequeno `#C44700`. Fonte Inter; raio de 10px em botão e campo e de
  16px em card e modal.

## Papéis e permissões

- Papel geral (`users.role`, menu em `lib/config/supplyModules.ts`): `ADMIN`
  (tudo + Parametrização), `BUYER` (Comprador) e `REQUESTER` (Requisitante).
- Permissões das Requisições (especificação, seção 3), em tabelas próprias:
  - por **empresa do grupo** (`business_unit_members`): pedir, comprar, receber, Diretoria;
  - por **setor** (`department_members`): criar, ver o setor, gestor.
  - **Administrador vale tudo** (decisão de 02/12/2026, API do desktop): quem tem o papel
    `ADMIN` recebe todas essas permissões em todas as empresas e setores da conta, inclusive
    os criados depois (`Access.ForAdmin`). Desde 03/12/2026 faz **de tudo**: aprova também o
    próprio pedido e vê, edita, envia e exclui as requisições dos outros, inclusive rascunhos
    (`Actor.IsAdmin`, `Scopes.Admin`). Cada ação fica no histórico com o nome de quem fez. Os
    avisos do sino seguem só as tabelas. **Exceção (08/12/2026): a Diretoria não vem do papel** —
    o administrador só aprova pela Diretoria nas empresas em que estiver marcado, como qualquer
    pessoa; na EngeBag só Emilson e Amilton são Diretoria.
- Alçadas por empresa em `business_units` (centavos). A regra de quem aprova e de
  cada transição de status é `lib/requisicoes/lifecycle.ts`; recebimento por item
  em `lib/requisicoes/receipt.ts`.
- Cadastros prontos (fase A): Parametrização › Empresas do grupo e Setores e
  permissões; Estoque › Produtos e serviços (catálogo do grupo).
- Fase B (Compras › Requisições, `app/(dashboard)/compras/requisicoes/`): rascunho
  (empresa e setor), itens com foto (bucket privado `requisition-photos`, link
  temporário), envio com número `SIGLA-NNNN/AA` (contador em `requisition_counters`)
  e histórico em `requisition_events`. Quem cria e quem vê: `lib/requisicoes/access.ts`;
  regras do item: `lib/requisicoes/items.ts`.
- Fase C (Compras › Aprovações, `app/(dashboard)/compras/aprovacoes/`): fila do que
  aguarda a etapa da pessoa (gestor ou diretor do setor, nunca o próprio pedido:
  `awaitsMyApproval`); a ficha abre com Aprovar (o estimado vira o aprovado) e
  Reprovar (motivo; volta como Devolvida). A mesma ficha aprova a partir de Requisições.
  Desde 04/12/2026 o envio tem **duas etapas** em qualquer valor: gestor do setor e depois
  **Diretoria da empresa** (`business_unit_members.is_director`, migration 0009; marcada em
  Cadastros › Usuários, por empresa), sempre por **duas pessoas** diferentes (quem aprovou
  como gestor não decide pela Diretoria, nem o administrador: `ManagerApprover`, do histórico);
  só então entra na fila de Compras. Gestor que pede ou setor sem gestor vai direto à Diretoria;
  quem é Diretoria e pede vai direto a Compras. Compra acima do aprovado segue com uma etapa
  só, pela alçada (`SubmissionRoute`; especificação, seção 5.1). O "Diretor" por setor
  (`department_members.is_director`) não é mais usado.
- Fase D (Compras › Fila de compras, `app/(dashboard)/compras/fila/`): para quem tem
  "comprar" na empresa. Registrar compra (data, previsão e valor de cada item; acima do
  aprovado volta para aprovação e, aprovada, o total da compra vira o aprovado),
  devolver, cancelar, alterar previsão e reabrir, todos com motivo. Botões por status e
  validação da compra: `lib/requisicoes/purchase.ts`.
- Fase E (Logística › Recebimento, `app/(dashboard)/logistica/recebimento/`): para quem
  tem "receber" na empresa. Cada recebimento é um lançamento (`requisition_receipts`,
  linhas em `requisition_receipt_lines`, migration 0005); desfazer grava um ESTORNO com
  motivo e quantidades negativas, nunca apaga. Status por item e formulário:
  `lib/requisicoes/receipt.ts`.
- Fase F: aviso pessoal no sino a cada mudança de status, na mesma transação (quem
  avisar: `lib/requisicoes/notify.ts`; gravação: `services/requisicoesNotify.ts`); PDF
  em `/compras/requisicoes/<id>/pdf` (`lib/requisicoes/pdf.ts`, `pdf-lib`); previsões de
  chegada das compradas na Agenda, com link para a requisição.
- Usuários no app desktop: **Cadastros › Usuários** (decisão de 03/12/2026, só ADMIN), lista e ficha
  com as seções Dados e Permissões (por empresa: pedir, comprar, receber, Diretoria; por setor: criar,
  ver o setor, gestor). API em `Api/Endpoints/UsuariosEndpoints.cs`; regras em
  `Domain/Usuarios/Usuarios.cs`; tela em `Views/Usuarios/` e `Views/Dialogos/CadastroUsuarioWindow`.
- Recusa e consultas (decisões de 08/12/2026, migration 0010): gestor e Diretoria têm três saídas —
  Aprovar, **Devolver para correção** (volta como Devolvida) e **Recusar** (status `RECUSADA`, fim do
  pedido; `stage` guarda a etapa da recusa). O histórico grava a etapa e o motivo em colunas próprias
  (`requisition_events.stage`/`reason`; vazias nos eventos antigos). A decisão leva a etapa vista na tela:
  se outra pessoa decidiu antes, a API avisa "já foi decidida". O comprador vê todas as requisições da
  empresa em qualquer etapa (sem aprovar). Telas: Compras › Pedidos pendentes, Pedidos recusados e
  Acompanhamento de entregas; a ficha mostra as etapas (`Domain/Requisicoes/Etapas.cs`). Contas de teste:
  `npm run seed:test-users` (senha em `SUPPLY_TEST_PASSWORD` no `.env.local`).
- Setores no app desktop: **Cadastros › Setores** (decisão de 07/12/2026, só ADMIN; antes só na web), lista e
  ficha com as seções Dados (nome, ativo, empresas do grupo) e Pessoas (criar, ver o setor, gestor). API em
  `Api/Endpoints/SetoresEndpoints.cs`; regras em `Domain/Setores/Setores.cs`; tela em `Views/Setores/` e
  `Views/Dialogos/CadastroSetorWindow`.
- Permissões por tela e ação (decisões de 03/12/2026): o grupo (`users.role`, na tela "Grupo") é o
  modelo e cada usuário pode ganhar ou perder ações (Consultar, Incluir, Alterar, Excluir, Cancelar,
  Aprovar); só as diferenças ficam em `user_permissions` (migration 0008). Regras e catálogo em
  `Domain/Permissoes/Permissoes.cs`; a API confere com `RequirePermissao` em cada rota das
  requisições. Administrador tem sempre tudo. Empresa e setor continuam dizendo onde a pessoa age.
  Desde 08/12/2026 o app busca o `/me` de novo sozinho (a cada 30 s, quando a janela volta ao foco
  e logo depois de salvar usuário, setor ou empresa) e o menu e o + das Requisições se atualizam
  na hora, sem sair e entrar (`ApiClient.MeMudou`).
- Usuários na versão web: Parametrização › Usuários e acesso convida (login no Supabase Auth com
  senha temporária mostrada uma vez e troca obrigatória), muda o papel, desativa
  (bloqueia o login no Auth e `users.active = false`) e gera nova senha. Regras e
  travas (nunca ficar sem administrador) em `lib/users/userAccess.ts`.
