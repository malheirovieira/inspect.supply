# Inspect Supply — especificação

Sistema de compras / supply chain da Inspect. Web (Next.js na Vercel) e, depois,
instalável no desktop pelo mesmo wrapper Electron do Talent. Substitui o
sistema de pedidos de compra em PHP usado hoje na empresa.

## Decisões (2026-10-30)

| Tema | Decisão |
| --- | --- |
| Para quem | Começa interno (uma empresa) e vira produto depois: multiempresa desde o início, sem cobrança/planos/console por enquanto. |
| Base | Repositório novo só com a casca do Talent (layout, padrões de tela, infraestrutura). Nada de RH, Maju/IA, console, cobrança ou landing. |
| Primeira versão | Cadastros, Requisição + aprovação, Cotação, Pedido de compra. |
| Sistema PHP | Migrar os dados depois (script de importação), com o sistema novo já funcionando. |
| Stack | Next.js 14 · Prisma 7 · Supabase (Auth + Postgres, região São Paulo) · Vercel. |
| Repositório | `github.com/malheirovieira/inspect.supply` · pasta `C:\Users\Info\Documents\Gabriel Malheiro\Project\inspect.supply`. |
| Supabase | Projeto `dsjiuojsjaqwefmtbsyw` (`https://dsjiuojsjaqwefmtbsyw.supabase.co`). |

## Fases

Cada fase: branch própria, validação (tsc, testes, build, navegador) e
aprovação da usuária antes da seguinte.

### Fase 0 — Base (feita, aguardando aprovação)

- Casca do Talent com menu superior: barra do topo, barra de módulos, abas
  como janelas (Alt+Q, meia tela, restaurar, arrastar), busca de telas, sino,
  Meu perfil com "Sair da conta".
- Login, recuperar senha, trocar senha (obrigatória no primeiro acesso).
- Início vazio com "Supply" ao fundo; Supply News (novidades em código).
- Parametrização › Dados da empresa (nome, razão social, CNPJ, contato,
  endereço com ViaCEP).
- Menu completo com as telas futuras como "Em breve".
- Banco: `0001_base.sql` (empresas, usuários, avisos do sino, filtros salvos).
- Script `npm run first-admin` (primeira empresa + administrador).

### Fase 1 — Cadastros

- **Usuários e acesso** (Parametrização): convidar, papel, desativar, redefinir
  senha — como Equipe e acesso do Talent.
- **Unidades de medida**: sigla, nome, casas decimais.
- **Categorias**: árvore simples (categoria › subcategoria).
- **Produtos e serviços**: código interno, descrição, tipo (produto/serviço),
  unidade, categoria, NCM (opcional), ativo.
- **Fornecedores**: CNPJ/CPF (BrasilAPI preenche razão social e endereço),
  nome fantasia, contatos (vários), endereço (ViaCEP), condições de pagamento,
  categorias que atende, ativo.
- **Centros de custo**: código, nome, responsável, ativo.
- Todas as listas no padrão do Talent (abre sem dados, funil, filtros salvos)
  e cadastro em janela; busca do topo passa a achar os registros.

### Fase 2 — Requisições e aprovação

- Requisição: solicitante, centro de custo, data de necessidade, itens
  (produto ou texto livre, quantidade, unidade, valor estimado), justificativa,
  anexos.
- Situações: Rascunho → Enviada → Em aprovação → Aprovada / Reprovada →
  Em cotação → Atendida / Cancelada.
- **Alçadas** (Parametrização): por centro de custo e faixa de valor, um ou
  mais níveis de aprovador; aprovação/reprovação com comentário; histórico
  imutável de quem fez o quê.
- Tela "Aprovações" com o que aguarda a pessoa; aviso no sino.

### Fase 3 — Cotação

- Cotação a partir de uma ou mais requisições aprovadas (agrupando itens).
- Convite a fornecedores (e-mail com os itens; depois, portal do fornecedor).
- Lançamento das propostas: preço unitário, prazo de entrega, frete,
  condição de pagamento, validade.
- **Mapa comparativo**: itens × fornecedores, menor preço destacado, escolha
  do vencedor por item (pode dividir entre fornecedores), justificativa
  quando não for o menor preço.

### Fase 4 — Pedido de compra

- Gerado da cotação (um pedido por fornecedor vencedor) ou direto (compra
  sem cotação, com justificativa).
- Aprovação do pedido pelas alçadas; número sequencial por empresa.
- PDF do pedido com os dados da empresa e envio por e-mail ao fornecedor.
- Situações: Emitido → Aprovado → Enviado → Recebido parcial / Recebido →
  Cancelado.

### Depois

Importação do sistema PHP · Recebimento e conferência (com nota fiscal) ·
Estoque · Contratos · Indicadores de compras · Portal do fornecedor · App
desktop (wrapper Electron) · Planos e console quando virar produto.

## Banco

- Toda tabela de negócio tem `company_id` e RLS ligado sem políticas (acesso
  só pelo servidor). Valores em centavos (inteiro) ou `numeric(14,4)` para
  quantidade/preço unitário — decidir na Fase 1.
- Histórico de alterações (quem/quando/o quê) desde a Fase 2, gravado na
  mesma transação da mudança.
