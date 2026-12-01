# SUPPLY: especificação da interface (app desktop WPF)

Versão 2, de 01/12/2026. Substitui a versão 1, herdada do OMAX, que descrevia abas, paleta azul e cantos menores.

O SUPPLY é o sistema de **compras da EngeBag**. Atende Compras, Estoque, Logística, Recebimento, Cadastros e Relatórios. **Não tem produção nem entrada de notas fiscais.**

**Ordem de prioridade em caso de conflito:** `LEIA-ME.md` > protótipo (`prototipo/*.dc.html`) > esta especificação.

Os `.dc.html` servem só de referência de medidas, cores e comportamento. **Não são código do app**: não copiar o HTML nem compilar.

Regra de conversão: 1 px do protótipo = 1 DIP no WPF (96 DPI).

---

## 1. Tokens de design

Os valores exatos estão em [`tokens-referencia.xaml`](tokens-referencia.xaml), a base de `Themes/Tokens.xaml`. Os ícones estão em [`icones-referencia.xaml`](icones-referencia.xaml), a base de `Themes/Icons.xaml`.

**Regra:** nenhuma cor, raio ou tamanho escrito direto nas telas. Tudo vem de `Themes/Tokens.xaml`, `Themes/Controls.xaml` e `Themes/Icons.xaml`.

### 1.1 Cores principais

| Token | Valor | Uso |
|---|---|---|
| `Cor.Primaria` | `#FF5C00` (Laranja Neon) | Cor única: botões primários, foco, seleção, marca "SUPPLY", módulo ativo (só o texto), ícone da janela |
| `Cor.PrimariaEscura` | `#D94E00` | Hover de links, texto sobre laranja claro |
| `Cor.PrimariaClara` | `#FFEEE3` | Seleção clara, círculo do perfil, pílula "Perfil: X" |
| `Cor.Hover` | `#F0F2F5` | Hover de menus, da pesquisa e dos itens; item selecionado na pesquisa (o texto continua escuro) |
| `Cor.Fundo` | `#F5F6F8` | Área de trabalho, conteúdo das janelas, **fundo da barra de pesquisa** |
| `Cor.BordaPesquisa` | `#E9ECF0` | Contorno da barra de pesquisa (hover `#DCE0E5`, aberta `#D5DAE1`). **Sem laranja.** |
| `Cor.Segmentado` | `#E9ECF1` | Módulo com o menu aberto; fundo do controle segmentado |
| `Cor.Texto` | `#1A1D23` | Texto principal; também o fundo do aviso escuro |
| `Cor.Perigo` | `#B42318` | "Remover", "Fechar sem salvar", "Fechar todas" |
| `Cor.FecharHover` | `#C42B1C` | Hover do Fechar da janela interna (texto branco) |
| `Cor.MarcaDagua` | `#D3D8DF` | "SUPPLY" grande do Início |
| `Cor.Overlay` | `#1A1D23` a 40% | Camada escura atrás da pesquisa e dos diálogos |

Não existe mais azul na interface.

### 1.2 Cantos

| Token | Valor | Onde |
|---|---|---|
| `Raio.Controle` | 6 | Botões, campos, segmentado, botões dos módulos, itens do painel do menu |
| `Raio.Lista` | 8 | Barra e cartão da pesquisa, itens da pesquisa, listas suspensas, teclas ("Ctrl K", "Esc") |
| `Raio.Cartao` | 10 | Cartões, diálogos, painel dos menus, cartão do login, botão Voltar, aviso escuro |
| `Raio.Janela` | 12 | Janelas internas (0 quando maximizadas) |
| `Raio.Pilula` | 999 | Selos ("Em breve", "Perfil: X") e o dia de hoje na agenda |

### 1.3 Tipografia

Fonte **Segoe UI**, com um visual leve.

| Protótipo (CSS) | WPF |
|---|---|
| peso 300 | `Light` (marca-d'água do Início) |
| peso 400 | `Normal` |
| peso 500 e 600 | `SemiBold` |
| peso 700 | `Bold` (só "SUPPLY" no login) |

Tamanhos usados: 11, 12, 13, 14, 15 (padrão), 16, 17, 18, 19, 21, 26, 28, 30, 34 e 128.

### 1.4 Sombras (DropShadowEffect, Direction 270, cor `#101828`)

| Uso | Blur | Depth | Opacity |
|---|---|---|---|
| Painel dos menus, listas suspensas | 8 | 2 | 0,12 |
| Diálogos (perfil, confirmação, nova data) | 16 | 4 | 0,16 |
| Aviso escuro | 16 | 4 | 0,20 |
| Pesquisa aberta | 32 | 12 | 0,18 |
| Janela interna ativa | 44 | 18 | 0,24 |
| Janela interna inativa | 14 | 4 | 0,10 |
| Janela maximizada, cartões e tabelas | sem sombra (só a borda de 1 px) | | |

### 1.5 Ícones

São ícones de traço fino (estilo Lucide), em grade 16×16, com traço 1,2, pontas arredondadas e sem preenchimento. Cada um é um `Geometry` em `Themes/Icons.xaml`. Não usar pacote NuGet de ícones.

---

## 2. Janela principal

Janela sem a borda do Windows (`WindowChrome`), com tamanho de referência 1366×1100 e tamanho mínimo sugerido de 1280×720.

```
┌────────────────────────────────────────────────────────────────────────────┐
│ Barra de título (62)  SUPPLY    [ 🔍 Pesquisar        Ctrl K ]   Bem-vindo de volta, Nome ▾ │ ─ ✕ │
├────────────────────────────────────────────────────────────────────────────┤
│ Barra de módulos (48)  ⌂ Início  📅 Agenda │ Compras ▾ … Relatórios ▾ │ Parametrização ▾   🔔 │
├────────────────────────────────────────────────────────────────────────────┤
│ Área de trabalho (fundo #F5F6F8): "SUPPLY" 128 Light no centro             │
│   + janelas internas por cima (seção 3)                                    │
├────────────────────────────────────────────────────────────────────────────┤
│ Rodapé (36)  © 2026 Tecnologia da Informação EngeBag          Versão 0.1.1 │
└────────────────────────────────────────────────────────────────────────────┘
```

### 2.1 Barra de título (62 px, fundo branco, borda inferior `Cor.Borda`)

Três colunas: as laterais têm a mesma largura (`*`), para a pesquisa ficar centralizada. O padding é 0 12 0 24 e o espaço entre as colunas é 16. A barra inteira arrasta a janela (`WindowChrome.CaptionHeight`). Os botões ficam com `IsHitTestVisibleInChrome`.

- **Esquerda:** "SUPPLY", 16 px, SemiBold, `CharacterSpacing` 60, `Cor.Primaria`.
- **Centro, barra de pesquisa** (480×40):
  - fundo `Cor.Fundo`, borda de 1 px `Cor.BordaPesquisa` e `Raio.Lista`;
  - padding 0 8 0 14;
  - lupa de 15 px (`#5B6270`) e "Pesquisar" (15 px, `Cor.Placeholder`);
  - tecla "Ctrl K" à direita (12 px, fundo branco, borda `Cor.Borda`, `Raio.Lista`, padding 3 7);
  - hover: borda `#DCE0E5`; clicar nela ou apertar Ctrl+K abre a pesquisa global (seção 4).
- **Direita:**
  - botão de texto "Bem-vindo de volta, ‹nome›" (14 px, altura 40, padding 0 10, `Raio.Controle`), com uma seta ▾ de 12 px e hover `Cor.Hover`; abre o "Meu perfil" (5.1);
  - divisória de 1×22 (`Cor.Borda`, margem 0 6);
  - **Minimizar, Maximizar/Restaurar e Fechar**, de 44×44, com ícone de 12 px `#5B6270`. O ícone de Maximizar vira Restaurar com a janela maximizada, e o Fechar fecha o app. **Decisão de 01/12/2026:** o hover não tem fundo; só o ícone escurece para `Cor.Texto`. O Fechar **não** fica vermelho.
- Não existe avatar nem foto na barra.

### 2.2 Barra de módulos (48 px, fundo branco, borda inferior `Cor.Borda`)

- Padding 0 12 0 16. À esquerda há um espaço vazio de 40 px, igual ao do sino, para os itens ficarem centralizados.
- **Itens centralizados**, com 2 px de espaço entre eles:
  - Botão: altura 36, padding 0 12, `Raio.Controle`, ícone 15 + texto 15 px, espaço 8.
  - Ordem: **Início**, **Agenda**, divisória, **Compras ▾**, **Estoque ▾**, **Logística ▾**, **Recebimento ▾**, **Cadastros ▾**, **Relatórios ▾**, divisória, **Parametrização ▾**.
  - As divisórias têm 1×22, `Cor.Borda` e margem 0 8.
  - A seta ▾ tem 10 px. Com o menu aberto, ela vira ▴.
- **Estados:**
  - normal: texto `Cor.Texto`, sem fundo;
  - hover: `Cor.Hover`;
  - **menu aberto**: fundo `Cor.Segmentado`;
  - **ativo** (módulo da janela ativa, ou Início quando não há janela visível): **só o texto em `Cor.Primaria`, SemiBold, sem caixa nem fundo**.
- **Direita:** o sino de notificações (40×40, ícone de 17 px). Clicar nele mostra os avisos que a API já envia.
- **Painel do menu** (`Popup`):
  - 600 px de largura, a 44 px abaixo do topo do botão; fundo branco, borda `Cor.Borda`, `Raio.Cartao` e sombra de menu;
  - Relatórios e Parametrização se alinham pela **direita** do botão; os demais, pela esquerda;
  - **cabeçalho** (padding 18 24 14, borda inferior): o nome do módulo em maiúsculas (12 px, SemiBold, `CharacterSpacing` 80, `#4B5260`) e a descrição (14 px, `#3F4654`);
  - **itens** em 2 colunas, com 4 px de espaço e padding 10 12 14. Cada item tem padding 12 e `Raio.Controle`:
    - nome: 15 px, `#2E3440`;
    - selo "Em breve": pílula de 12 px, padding 2 8, fundo `#EEF0F3`, texto `#3F4654`;
    - descrição: 13 px, `#4B5260`;
    - hover: `Cor.Hover`.
  - Itens com tela pronta **não levam selo** e o nome fica em `Cor.Texto`.
  - Clicar fora fecha o painel. Clicar num item fecha o painel e abre a tela numa janela interna.

### 2.3 Módulos e telas

Os textos são exatos.

| Módulo (ícone) | Descrição do módulo |
|---|---|
| Compras (`Icone.Compras`) | Solicitações, cotações, pedidos e aprovações de compra. |
| Estoque (`Icone.Estoque`) | Saldos, lotes, movimentações e ajustes de estoque. |
| Logística (`Icone.Logistica`) | Planejamento, carregamento e saída das cargas. |
| Recebimento (`Icone.Recebimento`) | Conferência e descarga dos materiais recebidos. |
| Cadastros (`Icone.Cadastros`) | Fornecedores, produtos, clientes e transportadoras. |
| Relatórios (`Icone.Relatorios`) | Compras, estoque, recebimentos e cargas. |
| Parametrização (`Icone.Parametrizacao`) | Usuários, perfis de acesso e parâmetros do sistema. |

| Módulo | Tela | Descrição | Situação |
|---|---|---|---|
| Compras | Solicitação de compra | Pedidos de material feitos pelas áreas. | **Pronta**: Requisições |
| Compras | Cotação | Cotações com fornecedores e comparação de preços. | Em breve |
| Compras | Pedido de compra | Emissão e acompanhamento dos pedidos. | **Pronta**: Fila de compras |
| Compras | Aprovação de compras | Aprovação de solicitações e pedidos por alçada. | **Pronta**: Aprovações |
| Compras | Acompanhamento de entregas | Prazos de entrega e pendências por fornecedor. | Em breve |
| Estoque | Situação de estoque | Saldos por cliente e lote ainda não expedidos. | Em breve |
| Estoque | Movimentações | Entradas, saídas e transferências entre locais. | Em breve |
| Estoque | Inventário | Contagem física e acerto de saldos. | Em breve |
| Estoque | Correção de lote | Ajustes nos dados de um lote. | Em breve |
| Logística | Planejamento de carga | Montagem das cargas por transportadora e data. | Em breve |
| Logística | Agendamento | Agenda de carregamentos e descarregamentos. | Em breve |
| Logística | Checklist de carregamento | Inspeção do caminhão antes de carregar. | Em breve |
| Logística | Expedição | Conferência dos volumes e saída da carga. | Em breve |
| Recebimento | Conferência física | Quantidade recebida conferida com o pedido de compra. | **Pronta**: Recebimento |
| Recebimento | Descarga | Preparo e conferência do descarregamento. | Em breve |
| Cadastros | Fornecedores | Dados, contatos e condições de pagamento. | Em breve |
| Cadastros | Produtos e materiais | Itens comprados, unidades e grupos. | Em breve |
| Cadastros | Clientes | Dados e locais de entrega dos clientes. | Em breve |
| Cadastros | Transportadoras e cidades | Cidades atendidas por transportadora. | Em breve |
| Relatórios | Compras por fornecedor | Valores e quantidades compradas por período. | Em breve |
| Relatórios | Posição de estoque | Saldos por produto, lote e local. | Em breve |
| Relatórios | Recebimentos do período | Materiais recebidos e divergências de conferência. | Em breve |
| Relatórios | Cargas expedidas | Saídas por transportadora e data. | Em breve |
| Parametrização | Usuários e perfis | Quem acessa cada processo. | Em breve |
| Parametrização | Parâmetros do sistema | Movimentos, séries e configurações. | Em breve |

**Decisão de 01/12/2026:** as quatro telas "Pronta" são as Requisições que já funcionam contra a API. Elas abrem em janela interna e são redesenhadas no visual novo. As permissões continuam vindo do `/me`: quem não tem acesso a uma tela vê o item, mas não consegue abri-lo.

Agenda (descrição "Carregamentos, descargas e compromissos.") e Início abrem direto pela barra de módulos.

### 2.4 Área de trabalho e Início

- O fundo é `Cor.Fundo`, com "SUPPLY" no centro (128 px, Light, espaçamento -30, `Cor.MarcaDagua`). O texto não reage ao mouse.
- **Início** minimiza todas as janelas. Sem janela visível, o módulo ativo é "Início".

### 2.5 Rodapé (36 px, fundo branco, borda superior `Cor.Borda`, 12 px, `#5B6270`, padding 0 16)

- À esquerda, "© 2026 Tecnologia da Informação EngeBag", cortado com "…" se faltar espaço.
- À direita, "Versão 0.1.1". O número vem da **versão do assembly** (`<Version>` no `.csproj`), nunca escrito na tela.

---

## 3. Janelas internas

Cada tela abre numa janela própria **dentro** da área de trabalho, por cima do "SUPPLY". Não são janelas do Windows.

### 3.1 Aparência

- **Quadro:**
  - fundo branco e `Raio.Janela`, com o conteúdo cortado pelo raio;
  - borda de 1 px: `#C3CDDB` na ativa e `#D5DAE1` nas outras;
  - sombra `Sombra.JanelaAtiva` na ativa e `Sombra.JanelaInativa` nas outras.
- **Topo** (60 px, padding 0 10 0 14, espaço 10, borda inferior `Cor.Borda`):
  - fundo branco na ativa e `#FAFBFC` nas outras;
  - **Voltar**: 36×36, borda `#D5DAE1`, `Raio.Cartao`, fundo branco, ícone de 16 px com traço 1,4; hover com fundo `#F3F5F8` e borda `#C3CAD4`;
  - ícone do módulo: 16 px em `Cor.Primaria`, numa área de 30×30;
  - nome do módulo (12 px, `#5B6270`), que não aparece na Agenda, e, embaixo, o **título** (15 px, SemiBold, `Cor.Texto` na ativa e `#5B6270` nas outras, cortado com "…");
  - **bolinha laranja** de 8 px quando há alterações não salvas, com a dica "Alterações não salvas";
  - um espaço flexível e a divisória 1×22;
  - **Minimizar**, **Maximizar/Restaurar** e **Fechar**:
    - 40×36 cada, sem borda e ícone de 12 px `#3F4654`;
    - hover sem fundo: só o ícone escurece para `Cor.Texto`, inclusive no Fechar, que não fica vermelho (decisão de 01/12/2026, no lugar do `#EEF1F5`/`#C42B1C` do protótipo);
    - dicas: "Minimizar", "Maximizar" ou "Restaurar", e "Fechar (Ctrl+W)".
- **Conteúdo:** fundo `Cor.Fundo`, com rolagem própria.
- **Alça de redimensionar:** 18×18 no canto inferior direito, ícone de 10 px `#9AA2AF`, cursor ↘ e a dica "Arraste para redimensionar". Some quando a janela está maximizada.
- **Maximizada:** ocupa a área de trabalho inteira, sem borda, sem raio e sem sombra.

### 3.2 Comportamento

1. **Abrir:** pelo menu, pela pesquisa ou pelo botão Agenda. Se a tela **já estiver aberta**, a janela dela vem para a frente e é restaurada se estiver minimizada. Nunca abre uma cópia.
2. **Posição inicial em cascata:** com `n` = número de janelas visíveis % 6, `x = 40 + 32·n`, `y = 24 + 28·n`, tamanho 1160×820, limitado à área disponível.
3. **Limite de 12 janelas.** O valor fica em configuração, não na tela. Ao tentar abrir a 13ª, aparece o aviso "Limite de 12 janelas. Feche uma janela para abrir outra."
4. **Ativar:** clicar em qualquer parte da janela a traz para a frente (`Panel.ZIndex` pela ordem) e a torna ativa.
5. **Arrastar** pelo topo (`Thumb` ou Behavior): só com o botão esquerdo, nunca a partir de um botão, e não quando a janela está maximizada. Limites: `x ≥ 120 − largura` e `0 ≤ y ≤` altura da área − 60.
6. **Redimensionar** pela alça: mínimo de 520×320.
7. **Maximizar/Restaurar** pelo botão ou com **duplo clique no topo**, mas não num botão. Restaurar volta à posição e ao tamanho anteriores.
8. **Minimizar:** a janela some e a ativa passa a ser a visível mais à frente. A janela minimizada volta quando é aberta de novo pelo menu ou pela pesquisa. **Não há barra de tarefas** (decisão de 01/12/2026).
9. **Voltar** e **Fechar** fecham a janela. Depois, a ativa passa a ser a última do histórico de ativação que continua visível e, se não houver, a visível mais à frente. O histórico guarda até 20 entradas.
10. **Alterações não salvas** (`IsDirty`): antes de fechar, aparece a confirmação (5.2).
11. **Início** minimiza todas.
12. **Atalhos:** Ctrl+W fecha a janela ativa e Ctrl+K abre a pesquisa.
13. **Estado preservado:** minimizar ou trocar de janela não recria a View. Filtros, rolagem e seleção continuam como estavam.

### 3.3 Aviso escuro

Aparece no canto inferior direito, 20 px acima do rodapé e à direita:
- fundo `Cor.Texto`, texto branco de 13 px, `Raio.Cartao` e `Sombra.Aviso`;
- padding 10 10 10 14 e um botão "×" de 24×24 com a dica "Fechar aviso".

Some quando o usuário abre ou ativa outra janela, ou depois de alguns segundos.

### 3.4 Tela pendente (padrão das telas "Em breve")

- O conteúdo fica centralizado, com largura máxima de 1240 e padding 24 28.
- Título de 26 px Normal e a descrição da tela (14 px, `#4B5260`).
- Cartão com altura mínima de 360, fundo branco, **borda tracejada** de 1 px `#C9CED6` e `Raio.Cartao`, com o texto centralizado "Esta tela ainda não foi desenhada. O conteúdo do processo aparece aqui." (15 px, `#3F4654`).
- **Só na compilação Debug:** botão "Simular uma alteração não salva" / "Salvar alterações", que liga e desliga o `IsDirty`. Com o `IsDirty` ligado, aparece o aviso amarelo "Esta janela tem alterações não salvas (bolinha laranja ao lado do nome). Ao fechar, o sistema pede confirmação."

---

## 4. Pesquisa global (Ctrl+K)

- Uma camada `Cor.Overlay` cobre **a janela inteira**, inclusive as barras. Clicar na camada fecha a pesquisa.
- **Cartão** (480 px):
  - fica sobre a barra de pesquisa, 9 px abaixo do topo da janela e centralizado como ela;
  - fundo branco, borda `#C9CED6`, `Raio.Lista` e `Sombra.Pesquisa`.
- **Topo** (44 px, padding 0 12 0 16, borda inferior `Cor.Divisoria`):
  - lupa de 16 px `#3F4654`;
  - campo sem borda, 15 px, com o foco automático e o placeholder "Pesquisar";
  - tecla "Esc" (11 px, borda `#D5DAE1`, `Raio.Lista`).
- **Resultados** (altura máxima de 420, com rolagem, padding 4 8 8):
  - **título de grupo**: 11 px em maiúsculas, `CharacterSpacing` 100, `#4B5260`, padding 12 10 6;
  - **sem texto digitado**, o grupo **SUGESTÕES** mostra Agenda, Solicitação de compra, Pedido de compra e Aprovação de compras;
  - **com texto**, os grupos são **TELAS** (até 5, do catálogo) e **REQUISIÇÕES** (até 4, buscadas na API pelo número, produto ou solicitante a partir de 2 letras, com "Buscando requisições…" enquanto espera); grupos vazios não aparecem. **Decisão de 01/12/2026:** os grupos Clientes e Lotes do protótipo, que eram dados inventados, ficam de fora até existirem cadastros reais;
  - **item** (36 px, padding 0 12, espaço 12, `Raio.Lista`, 14 px):
    - ícone de 16 px, nome em `Cor.Texto` e " · complemento" em `#5B6270`, cortado com "…";
    - o complemento de uma tela é o módulo, mais " · em breve" se a tela estiver pendente;
  - **selecionado**: fundo `Cor.Hover` e o ícone ↵ (14 px) à direita. O hover do mouse também seleciona;
  - **sem resultado**: "Nada encontrado para “termo”." (14 px, centralizado, padding 28 10).
- **Rodapé** (padding 10 16, borda superior `Cor.Divisoria`, fundo `#FAFBFC`, 12 px `#4B5260`), com as teclas em caixinhas: ↑ ↓ navegar · Enter abrir · Esc fechar.
- **Teclas:** ↓ e ↑ circulam pela lista, Enter abre o item selecionado e Esc fecha.
- **Busca:** ignora acentos e maiúsculas e procura no nome, no complemento e na descrição da tela.
- **Abrir:** uma tela abre em janela, o Início minimiza todas e uma requisição abre a ficha dela.

---

## 5. Diálogos

Todos usam a mesma camada `Cor.Overlay` sobre a janela inteira (OverlayHost), **sem desfoque**. O conteúdo fica centralizado na horizontal e preso ao alto.

### 5.1 Meu perfil (abre por "Bem-vindo de volta")

O diálogo tem 520 px, margem superior de 72, `Raio.Cartao`, borda `Cor.Borda` e `Sombra.Dialogo`. Clicar fora ou apertar Esc fecha.

- **Cabeçalho** (padding 24 24 20, borda inferior):
  - círculo de 48 px `#FFEEE3` com o ícone de usuário laranja;
  - "Meu perfil" (19 px, SemiBold);
  - "‹nome› · ‹setor›" (14 px, `#4B5260`);
  - pílula "Perfil: ‹setor›" (12 px, fundo `#FFEEE3`, texto `#D94E00`, padding 3 9);
  - botão fechar de 40×40, fundo `Cor.Hover` e `Raio.Controle`.
- **Corpo** (padding 24, espaço 20):
  - **Foto de perfil**: círculo de 72 px `#FFEEE3` (ou a foto), o título "Foto de perfil" (14 px, SemiBold), os botões "Enviar foto" (com ícone) e "Remover" (texto `Cor.Perigo`), ambos com 40 px de altura, borda `Cor.Borda` e `Raio.Controle`, e a dica "PNG, JPG ou WEBP, até 2 MB." (13 px, `#5B6270`);
  - **DADOS PESSOAIS**: título de seção em maiúsculas de 12 px, espaçamento 50, `#5B6270`, com uma borda superior antes. Os campos têm 44 px e padding 0 14:
    - "Nome", editável;
    - "Setor e perfil de acesso", desabilitado (fundo `#F7F8FA`, texto `#4B5260`), com a dica "Definido pela TI. Peça a alteração se precisar de outro acesso.";
  - **ALTERAR SENHA**:
    - "Senha atual";
    - "Nova senha" e "Confirmar nova senha", lado a lado com 12 px de espaço;
    - dica "Deixe os campos de senha em branco para manter a senha atual."
- **Rodapé** (padding 16 24, borda superior, fundo `#FAFBFC`):
  - à esquerda, "Sair da conta" (ícone de saída, 14 px, `#3F4654`), que encerra a sessão e volta ao login;
  - à direita, "Cancelar" (secundário) e "Salvar alterações" (primário), com 44 px.
- **Dados:** nome, setor e perfil vêm do `/me`. A troca de senha confere a senha atual na API, e a nova senha precisa ter pelo menos 8 caracteres e ser igual à confirmação. Salvar o nome e a foto precisa de rotas novas na API, que entram na Fase 5. Até lá, esses campos ficam visíveis, mas sem salvar, com a dica "Em breve".

### 5.2 Confirmação de fechar

- **Diálogo:** 440 px, margem superior de 160, borda `#D5DAE1`, `Raio.Cartao` e `Sombra.Dialogo`.
- **Corpo** (padding 22 22 18, espaço 14):
  - círculo de 36 px `#FFF4D6` com o ícone de aviso `#6B4100`;
  - título de 17 px SemiBold e texto de 14 px `#3F4654`.
- **Rodapé** (padding 14 22, borda superior, fundo `#FAFBFC`, alinhado à direita, espaço 8):
  - "Cancelar" (secundário, 36 px);
  - botão de perigo (fundo `Cor.Perigo`, texto branco SemiBold, 36 px).
- **Textos para uma janela:**
  - título: "Fechar a janela “‹título›”?";
  - texto: "Esta janela tem alterações que ainda não foram salvas. Se fechar agora, elas serão perdidas.";
  - botão: **Fechar sem salvar**.
- **Textos para várias janelas:**
  - título: "Fechar todas as janelas?";
  - texto: "A janela “X” tem alterações não salvas." ou "N janelas têm alterações não salvas: A, B." seguido de "Se continuar, elas serão perdidas.";
  - botão: **Fechar todas**.
- **Teclas:** Esc cancela e Enter **não** confirma, para evitar perda acidental.

---

## 6. Login (janela de 1080×820, sem borda, fundo `Cor.FundoLogin`)

- **Topo** (padding 14 20 0 24): "SUPPLY" (30 px, Bold, espaçamento -20, `Cor.Primaria`) à esquerda; Minimizar e Fechar (44×44) à direita. O topo arrasta a janela.
- **Cartão central** (466 px, branco, `Raio.Cartao`, padding 28 28 24):
  - **"Entrar"** (34 px, Normal);
  - um texto de 15 px `#4B5260`: "Novo cadastro no SUPPLY? Solicite seu acesso via **ticket** ou via **WhatsApp**.":
    - as palavras em destaque são links laranja (SemiBold) que abrem o navegador;
    - as URLs vêm de `appsettings.json` (`Suporte:UrlTicket`, `Suporte:UrlWhatsApp`), nunca escritas no código;
    - sem URL configurada, a palavra aparece como texto comum.
  - **Login** (o e-mail do usuário) e **Senha**:
    - rótulo de 14 px; campo de 46 px, fundo `#F3F4F6`, borda `#DDE1E6`, `Raio.Controle` e 15 px;
    - no foco, a borda fica em `Cor.Primaria`;
    - a senha tem um botão de olho (44×40) que alterna entre "Mostrar senha" e "Ocultar senha".
  - **"Esqueceu a senha?"** (link de 15 px, SemiBold): envia o link de redefinição para o e-mail digitado (`/auth/recover`);
  - **botão Entrar** (largura total, 46 px, `Cor.Primaria`, 16 px, SemiBold): fica desabilitado enquanto entra. Enter também entra;
  - uma mensagem de erro aparece acima do botão quando o login falha;
  - **termos** (13 px, `#4B5260`): "Ao continuar, você aceita o Contrato do Usuário, a Política de Privacidade e a Política de Cookies do SUPPLY.".
- **Rodapé** (padding 16 24 18, 13 px, `#4B5260`, centralizado):
  - "SUPPLY © 2026" seguido de Contrato do Usuário · Política de Privacidade do SUPPLY · Diretrizes da Comunidade · Política de Cookies · Política de Direitos Autorais · Enviar feedback;
  - abaixo, "Idioma ▾".
  - Os links abrem as URLs de `appsettings.json` (`Links:*`). Sem URL configurada, aparecem como texto comum. "Idioma" só tem pt-BR por enquanto.
- **Sessão:** o login usa o Supabase Auth pela API. O refresh token é guardado com DPAPI, como hoje. Se a API exigir a troca de senha no primeiro acesso, a troca abre antes da janela principal.

---

## 7. Agenda (janela "Agenda", sem nome de módulo no topo)

Conteúdo com padding 24 28 28 e espaço 20.

- **Cabeçalho:**
  - "Agenda" (28 px, Normal, espaçamento -10);
  - abaixo, "Hoje, ‹dia da semana›, ‹d› de ‹mês› · N compromissos" (14 px, `#4B5260`). A contagem não inclui feriados, e o texto usa "nenhum compromisso" ou "1 compromisso" quando for o caso;
  - à direita, o botão primário **Nova data** (40 px, ícone `Icone.NovaData`).
- **Cartão** (branco, borda `Cor.Borda`, `Raio.Cartao`):
  - **Linha de filtros** (padding 16 20, borda inferior):
    - campo de pesquisa (até 380, mínimo 220, 38 px, borda `#C9CED6`, `Raio.Lista`) com o placeholder "Cliente, lote ou compromisso";
    - "Exibir" e uma lista de 190 px com Todos, Carregamentos, Descargas, Compromissos e Feriados. Cada opção tem a marca de cor do tipo e ✓ na escolhida, e o hover é `#FFF6F0`;
    - à direita: Filtros (38×38), Limpar filtros (38×38), Pesquisar (38×38, primário) e o segmentado **Mês | Semana**:
      - o segmentado tem fundo `Cor.Segmentado`, padding 3 e botões de 32 px;
      - o botão ativo tem fundo laranja e texto branco SemiBold.
  - **Navegação** (padding 16 20): ‹ e › (36×36), "Hoje" e o período (21 px), como "novembro de 2026" ou "22 a 28 de novembro de 2026"; à direita, a legenda dos 4 tipos.
  - **Mês:**
    - grade de 7 colunas DOM … SÁB, num cartão interno com borda e `Raio.Cartao`; cabeçalho `#F7F8FA` com 12 px SemiBold e espaçamento 60;
    - células com altura mínima de 112 e padding 8;
    - número do dia de 28 px: em `#9AA1AD` fora do mês; hoje em círculo laranja com texto branco e a célula com fundo `#FFF3EB`;
    - até 3 eventos por dia ("hh:mm Título", 12 px, `Raio.Controle`, borda esquerda de 3 px na cor do tipo), seguidos de "+N mais" em laranja;
    - clicar no número abre "Nova data" naquele dia.
  - **Semana:**
    - 7 colunas com altura mínima de 460; cabeçalho com o nome curto e o número de 30 px (hoje em laranja, coluna de hoje com fundo `#FFF9F5`);
    - cartões de evento: "hh:mm · Tipo", título e detalhe;
    - "Sem compromissos" quando o dia está vazio, e o botão tracejado "+ Adicionar".
  - **Aviso amarelo:** "**Dados de exemplo.** Compromissos e clientes são inventados. Ainda falta definir de onde a agenda lê os dados."
- **Cores dos tipos:**

| Tipo | Fundo | Texto | Borda |
|---|---|---|---|
| Carregamento | `#FFEEE3` | `#D94E00` | `#FF5C00` |
| Descarga | `#EAF6EE` | `#14532D` | `#15803D` |
| Compromisso | `#FFF4D6` | `#6B4100` | `#D9A21B` |
| Feriado | `#EEF0F3` | `#3F4654` | `#9AA1AD` |

- **Nova data** (diálogo de 480 px, margem superior de 80):
  - cabeçalho "Nova data" (18 px) com o botão fechar;
  - **Tipo**: segmentado com Carregamento, Descarga e Compromisso;
  - Data e Hora lado a lado; Título, com o exemplo "Ex.: Carregamento · Cliente Exemplo"; Observação (3 linhas), com o exemplo "Transportadora, lote, placa…";
  - rodapé com Cancelar e **Salvar**, que fica desabilitado (`#FFC9A3`) sem título ou sem data;
  - salvar acrescenta o evento só na memória e leva o calendário até a data dele.
- **Dados (decisão de 01/12/2026):** a Agenda usa dados de exemplo, como no protótipo: feriados nacionais e compromissos inventados. A data de hoje é a real.

---

## 8. Implementação em WPF (MVVM com CommunityToolkit.Mvvm)

- **Temas:** `Themes/Tokens.xaml`, `Themes/Icons.xaml` e `Themes/Controls.xaml`, que traz os botões primário, secundário, de perigo e de ícone, TextBox, PasswordBox, ComboBox, ScrollBar fina, ToolTip e o selo pílula.
- **Code-behind:** só o que for puramente visual, como arrastar, redimensionar e o foco. Todo o resto fica nos ViewModels, com `[ObservableProperty]` e `[RelayCommand]`.
- **ViewModels e serviços:**
  - `ShellViewModel`: módulos, menu aberto, janelas, pesquisa, perfil e aviso;
  - `JanelaViewModel`: `Id`, `Titulo`, `Modulo`, `Icone`, `X`, `Y`, `Largura`, `Altura`, `Maximizada`, `Minimizada`, `Ativa`, `ZOrdem`, `IsDirty` e `Conteudo`;
  - `INavegacaoJanelas`: `Abrir`, `Fechar`, `Ativar`, `Minimizar`, `MinimizarTodas` e `AlternarMaximizar`. Tem as regras da seção 3.2 e testes de unidade;
  - `CatalogoTelas`: a tabela da seção 2.3, com um `Func<object>` para cada tela pronta.
- **Área de trabalho:** um `ItemsControl` com `Canvas` como painel. Os itens se ligam a `Canvas.Left`, `Canvas.Top` e `Panel.ZIndex`. As Views ficam vivas enquanto a janela existir.
- **Arrastar e redimensionar:** `Thumb` (`DragDelta`) atualiza X, Y, Largura e Altura no ViewModel pelos comandos, e os limites ficam no serviço.
- **OverlayHost:** um `Grid` na raiz da janela, acima de tudo, com um retângulo `Cor.Overlay` e o conteúdo do modal (pesquisa, perfil ou confirmação). Ele cobre também as barras.
- **Atalhos:** `InputBindings` na janela principal (Ctrl+K e Ctrl+W).
- **Versão no rodapé:** lida do assembly (`AssemblyInformationalVersion`), sem o sufixo `+hash`.
