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
| `Cor.FecharHover` | `#C42B1C` | Não usado: os botões de fechar não ficam vermelhos (decisão de 01/12/2026) |
| `Cor.MarcaDagua` | `#D3D8DF` | "SUPPLY" grande do Início |
| `Cor.Overlay` | `#1A1D23` a 40% | Camada escura atrás da pesquisa e dos diálogos |

Não existe mais azul na interface.

### 1.2 Cantos

| Token | Valor | Onde |
|---|---|---|
| `Raio.Controle` | 6 | Botões, campos, segmentado, botões dos módulos, itens do painel do menu |
| `Raio.Lista` | 8 | Barra e cartão da pesquisa, itens da pesquisa, listas suspensas, teclas ("Ctrl K", "Esc") |
| `Raio.Cartao` | 10 | Cartões, diálogos, painel dos menus, cartão do login, botão Voltar, aviso escuro |
| `Raio.Janela` | 12 | Reservado (as janelas internas viraram abas) |
| `Raio.Pilula` | 999 | Selos ("Em breve", "Perfil: X") e o dia de hoje na agenda |

### 1.3 Tipografia

- **Marca "SUPPLY"** (decisão de 01/12/2026): o mesmo padrão em todo lugar, na barra de título, no login, no centro do Início e nas janelas de filtro e perfil. É sempre Segoe UI de peso **Normal** (`Peso.Logo`) com as letras bem juntas (`Espacamento.Logo` = -70). Só a cor e o tamanho mudam conforme o lugar.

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
| (reservado) janela flutuante ativa | 44 | 18 | 0,24 |
| (reservado) janela flutuante inativa | 14 | 4 | 0,10 |
| Janela maximizada, cartões e tabelas | sem sombra (só a borda de 1 px) | | |

### 1.5 Ícones

São ícones de traço fino (estilo Lucide), em grade 16×16, com traço 1,2, pontas arredondadas e sem preenchimento. Cada um é um `Geometry` em `Themes/Icons.xaml`. Não usar pacote NuGet de ícones.

---

## 2. Janela principal (estilo TOTVS RM, decisão de 01/12/2026)

As barras foram compactadas. O menu suspenso dos módulos deu lugar a uma **faixa de ícones**, e uma **barra lateral** à direita traz Ações rápidas e Ajuda. A janela tem 6 linhas: barra de título, abas dos módulos, faixa, abas abertas com a barra de caminho, área de trabalho com a barra lateral, e rodapé.

### 2.1 Barra de título (44 px, fundo cinza-chumbo `Cor.BarraTitulo` #2B2B2E, como a barra de endereço do navegador no modo escuro, padding 0 4 0 14)

Decisão de 01/12/2026: a barra de cima é escura para separar o cabeçalho da área de trabalho. Os tons são neutros, sem azul. Os textos ficam em `Cor.TextoBarra` (#E8E8EA) e os ícones e botões da janela em `Cor.TextoBarraApoio` (#B1B1B6), que fica branco no hover. O hover dos botões de texto usa `Cor.HoverBarra`. A pesquisa fica mais escura que a barra, como o campo de endereço: fundo `Cor.PesquisaBarra` (#1E1E20) com borda `Cor.BordaPesquisaBarra`, e as divisórias também usam essa cor. A marca segue em laranja. Os menus que abrem da barra (empresa e notificações) continuam brancos. Os estilos são os `*Escura`/`*Escuro` do Controls.xaml. **Todas as janelas próprias do Windows** usam a mesma barra escura (SUPPLY | ícone e título | Minimizar e Fechar): Meu perfil, Filtros, Dados da empresa, Nova empresa e Grupo empresarial, e também as janelas antigas pelo estilo `AppWindow` (ficha da requisição, nova requisição, item, compra, recebimento, motivo e troca de senha). Diálogo fora da barra de tarefas não mostra o Minimizar.

Decisão de 02/12/2026: **todas as janelas têm cantos levemente arredondados**, o canto padrão do Windows 11 (cerca de 8 px), pedido ao sistema por `Services/CantosJanela.cs` quando cada janela carrega. Maximizada, a janela volta ao canto reto. No Windows 10 os cantos ficam retos.

Decisão de 02/12/2026: os nomes das abas dos módulos (início, agenda, compras…) e da faixa (botões e grupos) aparecem **em caixa baixa**, pelo `CaixaBaixaConverter`; o nome original segue nos ViewModels, nas abas abertas e na pesquisa. O traço de todos os ícones (`Icone.Traco`) passou de 1,2 para 1, sem aspecto de negrito.

Decisão de 02/12/2026: o "SUPPLY" grande do Início é **estático**: fica centralizado na área abaixo da barra de módulos inteira (faixa, linha de abas e área de trabalho) e não desce quando a faixa fixa abre. Some quando há aba ativa. Para parecer igual à marca do canto em 128 px, usa peso `Peso.MarcaDagua` (Light) e `Espacamento.MarcaDagua` (-85), na mesma cor cinza `Cor.MarcaDagua`.

- **À esquerda:**
  - "SUPPLY" (`Texto.Marca`), seguido de uma divisória;
  - o **botão da empresa** (decisões de 01/12/2026): ícone `Icone.Empresa`, o **código** e a **razão social** da empresa selecionada (ou o nome fantasia, se faltar a razão social), seguidos de ▾ (vira ˄ com o menu aberto). Clicar abre o **menu da empresa**:
    - **Cartão:** 400 px, no estilo da pesquisa: borda `Cor.BordaCampo`, `Raio.Lista` e sombra de menu.
    - **Cabeçalho:** "EMPRESA SELECIONADA", o código em laranja com a razão social e o CNPJ formatado.
    - **Opções** (linhas de 36 px como os resultados da pesquisa):
      - **Alterar dados da empresa**: abre a janela "Dados da empresa";
      - **Alterar empresa selecionada**: abre, no próprio menu, a lista das empresas do grupo que a pessoa acessa, com o código em laranja, a razão social e ✓ na atual. Escolher outra grava a escolha no usuário, fecha o menu e recarrega as listas abertas;
      - **Cadastrar empresa** (só ADMIN): abre a janela "Nova empresa", vazia e com o próximo código livre já sugerido. Salvar faz `POST /empresas`, com as mesmas validações e checagem de código, sigla e nome fantasia repetidos. A empresa entra ativa, e o menu recarrega;
      - **Alterar grupo empresarial**: abre a janela "Grupo empresarial".
    - **Sem nenhuma empresa:** o cabeçalho mostra o nome do grupo e o aviso "Nenhuma empresa cadastrada no grupo. Use “Cadastrar empresa”." Para quem não é ADMIN, o aviso é "Nenhuma empresa liberada para você. Fale com o administrador."
    - **Rodapé:** "Grupo empresarial: ‹nome›".
    - **Permissão:** só ADMIN altera os dados. Para os outros, as duas opções de alterar ficam desabilitadas, com a dica "Só administradores alteram os dados.". Trocar a empresa selecionada vale para todos.
    - **Efeito da empresa selecionada:** as listas de requisições (Requisições, Aprovação, Pedido de compra e Conferência) mostram só essa empresa, e a nova requisição já vem com ela. A escolha fica em `users.selected_business_unit_id`. Se a pessoa perder o acesso a ela, vale a primeira empresa acessível.
    - **Janelas "Dados da empresa" e "Grupo empresarial":** janelas próprias do Windows, como o Meu perfil (680×820).
      - Seções: IDENTIFICAÇÃO, ENDEREÇO e CONTATO.
      - A empresa tem código, sigla, nome fantasia, razão social, CNPJ e inscrição estadual; o grupo tem nome, razão social, CNPJ e inscrição estadual.
      - Endereço: CEP, rua, número, bairro, cidade e UF. Contato: telefone e e-mail.
      - Cada campo mostra o seu erro embaixo. As regras ficam em `Domain/Empresas/Cadastro.cs`, e a API confere de novo, inclusive código e sigla únicos no grupo.
- **No centro:** a barra de pesquisa (420×30), com "Pesquisar telas e requisições..." e a tecla "Ctrl K". Abre a pesquisa global.
- **À direita:**
  - o sino (30×30, bolinha laranja quando há não lidos);
  - o usuário: círculo de 22 px com a foto ou as iniciais (fundo `Cor.PrimariaClara`, texto `Cor.PrimariaEscura`), o nome de exibição e ▾. Abre o Meu perfil;
  - uma divisória, depois Minimizar, Maximizar/Restaurar e Fechar (44×44).
- A barra arrasta a janela.

### 2.2 Abas dos módulos (38 px, fundo branco, borda inferior `Cor.Borda`; abas de 32 px com 3 px de folga abaixo do título)

- **Início** e **Agenda** (texto de 13 px, ícone de 13): abrem direto e ficam laranja quando estão à vista. Depois deles vem uma divisória.
- Depois vêm os módulos: Compras, Estoque, Logística, Recebimento, Cadastros e Relatórios; uma divisória separa Parametrização.
  - O módulo selecionado fica como uma aba: fundo `Cor.SuperficieSuave`, contorno `Cor.Borda` e cantos 4 4 0 0, encostado na faixa.
  - Ao passar o mouse, o fundo muda para `Cor.Hover`.
- **Faixa** (regra da usuária, 01/12/2026). A janela abre com a faixa recolhida, e nenhum módulo fica com cara de selecionado enquanto a faixa não aparece.
  - **Um clique** num módulo mostra a faixa **por cima** do conteúdo, com sombra. Ela some ao escolher uma tela, ao clicar fora ou ao clicar de novo no mesmo módulo. Clicar em outro módulo troca a faixa.
  - **Dois cliques** num módulo **fixam** a faixa aberta: ela passa a ocupar a sua linha e continua aberta ao escolher telas. Com a faixa fixa, um clique só troca o módulo, e dois cliques recolhem de novo.
  - O **^** no fim da linha faz o mesmo que os dois cliques. Com a faixa recolhida, ele vira ˅.
  - A faixa flutuante é uma camada dentro da janela, não um Popup, para a linha dos módulos receber o segundo clique.

### 2.3 Faixa de ícones e telas

- **Faixa:** 96 px, fundo `Cor.SuperficieSuave`, borda inferior `Cor.Borda`.
- **Grupos:** cada grupo tem uma divisória à direita e o nome embaixo (11 px, `Cor.TextoTerciario`).
- **Botões:** ícone de 18 px em cima e nome embaixo (12 px, até 2 linhas, largura de 58 a 110).
  - A dica mostra a descrição da tela e, quando houver, "(Em breve)" ou "(Sem acesso)".
  - "Sem acesso" fica desabilitado.

| Módulo | Grupo | Telas |
|---|---|---|
| Compras | Movimentos | Requisições ✓, Cotação, Pedido de compra ✓ |
| Compras | Controle | Aprovação de pedidos ✓, Pedidos pendentes ✓, Pedidos recusados ✓, Acompanhamento de entregas ✓ |
| Estoque | Movimentos | Movimentações, Correção de lote |
| Estoque | Controle | Situação de estoque, Inventário |
| Logística | Planejamento | Planejamento de carga, Agendamento |
| Logística | Operação | Checklist de carregamento, Expedição |
| Recebimento | Movimentos | Conferência física ✓, Descarga |
| Cadastros | Acesso | Usuários ✓ (só administrador; antes "Parametrização › Usuários e perfis") |
| Cadastros | Cadastros | Fornecedores, Produtos e materiais, Clientes, Transportadoras e cidades |
| Relatórios | Relatórios | Compras por fornecedor, Posição de estoque, Recebimentos do período, Cargas expedidas |
| Parametrização | Sistema | Parâmetros do sistema |

✓ = tela pronta (as listas de Requisições e Usuários). "Solicitação de compra" passou a se chamar **Requisições**.

### 2.4 Área de trabalho, barra lateral e Início

- Sem aba ativa, "SUPPLY" aparece no centro (Início).
- **Barra lateral** (24 px, borda esquerda `Cor.Borda`): abas verticais **Ações rápidas** e **Ajuda**, com texto de 12 px girado e ‹.
  - A aba do painel aberto fica com fundo `Cor.PrimariaClara` e texto `Cor.PrimariaEscura`.
  - Clicar de novo, ou no › do cabeçalho do painel, fecha o painel.
- **Painel** (250 px, branco, borda esquerda): cabeçalho de 38 px com o título SemiBold de 13 px e ›. O corpo rola. Seções em maiúsculas de 11 px, `Cor.TextoTerciario`.
  - **Ações rápidas:**
    - ABRIR: Requisições, Cotação e Pedido de compra (Compras) e Agenda, cada um com o ícone do módulo, o nome e o módulo em cinza à direita;
    - TELAS RECENTES: as últimas 8 telas visitadas, a mais recente primeiro. Sem nenhuma: "As telas que você visitar aparecem aqui.".
  - **Ajuda:**
    - ATALHOS DE TECLADO: Pesquisar telas Ctrl+K · Incluir registro Insert · Editar registro Enter · Excluir registro Delete · Atualizar a lista F5 · Fechar a aba Ctrl+W;
    - DICAS (com marcador): botão direito na aba; agrupar arrastando o título da coluna; arrastar a borda do título; dois cliques no módulo.
- **Botão direito numa aba:** Fechar, Fechar as outras, Fechar as da direita e Fechar todas.
- **Teclas na grade de Requisições:**
  - Insert inclui (quando a tela tem inclusão);
  - Enter abre;
  - Delete exclui, só o próprio rascunho e depois de confirmar.

### 2.5 Rodapé (28 px, fundo branco, borda superior `Cor.Borda`, 12 px, `#5B6270`, padding 0 16)


- À esquerda, "© 2026 Tecnologia da Informação EngeBag", cortado com "…" se faltar espaço.
- À direita, "Versão 0.1.1". O número vem da **versão do assembly** (`<Version>` no `.csproj`), nunca escrito na tela.

---

## 3. Abas

**Decisão de 01/12/2026:** no lugar das janelas internas do protótipo (`Abas.dc.html`), cada tela aberta vira uma **aba** numa linha logo abaixo da barra de módulos. Exemplo: abrir a Agenda cria uma aba, abrir um cadastro cria outra e abrir o Pedido de compra cria mais uma.

### 3.1 Linha de abas (32 px, quase encostada na faixa, fundo `Cor.Segmentado`, borda inferior `Cor.Borda`, padding 0 6 0 8)

**Decisão de 01/12/2026:** visual igual ao das telas do Inspect (imagem de referência enviada pela usuária).

- Só aparece quando há pelo menos uma aba aberta.
- **Chip da aba** (180×30, padding 0 6 0 10, cantos de cima 6, 4 px entre chips):
  - ícone do módulo (14 px) e título (13 px, cortado com "…"); à direita, a **bolinha laranja** de 7 px quando há alterações não salvas e o "×" (20×20, ícone de 10 px);
  - **inativa:** fundo `Cor.Divisoria`, texto `Cor.TextoSecundario`, ícone `Cor.TextoTerciario`; hover `Cor.Fundo`;
  - **ativa:** fundo branco, borda `Cor.Borda` em cima e dos lados, texto `Cor.Texto` SemiBold e ícone `Cor.Primaria`. Ela cobre a linha de baixo e se liga à barra de caminho;
  - o "×" não tem fundo no hover; só o ícone escurece;
  - dica: o caminho "Módulo › Tela" (a Agenda é só "Agenda").
- Abas que não cabem rolam na horizontal (roda do mouse), e a ativa sempre fica à vista.
- **À direita, só um × "Fechar todas as abas"** (28×28, só ícone, sem fundo no hover). A lista de abas foi removida a pedido da usuária (01/12/2026). Abas com alterações não salvas fazem uma única confirmação.

### 3.2 Voltar, Atualizar e conteúdo

- **Sem barra de caminho** (decisão de 01/12/2026): ela foi apagada. Na **aba ativa**, ao lado do título e antes do ×, ficam:
  - **Voltar** (←, 20×20): volta para a aba ativada antes, ou para o Início, pulando abas já fechadas. Fica apagado quando não há para onde voltar;
  - **Atualizar** (⟳, 20×20, também **F5**): recarrega os dados da tela.
  - A aba ativa fica um pouco mais larga (`Largura.AbaAtiva` = 228) para caber os dois botões. O caminho "Módulo › Tela" aparece na dica da aba.
  - O título da aba ativa fica em peso normal, sem negrito (pedido de 01/12/2026). A aba ativa se destaca pelo fundo branco, pelo contorno e pelo ícone laranja.
- **Conteúdo** com fundo branco **encostado nas bordas da aba** (`Padding.Tela` = 0), sem cartão, sem contorno e sem cantos, como as janelas do TOTVS (decisão de 02/12/2026; antes era margem de 8 px com cartão). Sem aba ativa, aparece o "SUPPLY" do Início.
- **Decisão de 01/12/2026:** as telas **não têm título nem descrição** (o nome já está na aba). Abrem direto na filtragem. Cantos quase retos (`Raio.Tela` = 2) no cartão, nos campos e nos botões do conteúdo.
- **Telas de lista:**
  - área branca sem cartão (`Superficie.Tela`) ocupando a aba inteira, com a **barra de filtros** no topo (padding 12 16, linha embaixo): busca com lupa (380 px), "Exibir" + lista (200 px), ambos **preenchidos** (fundo `Cor.Hover`, sem contorno, 36 px); à direita, "limpar" (× com contorno, 36×36) e **pesquisar** (lupa, laranja, 36×36). **Incluir** (decisão de 02/12/2026, como no TOTVS RM): nas telas de lançamento, o **primeiro botão da barra** é o **+** (36×36, contorno, + laranja com traço `Icone.TracoIncluir`, tecla **Insert**), seguido de uma divisória. Na tela de Requisições ele cria a requisição (rascunho → enviada ao gestor/diretoria → comprador). Fica sempre à vista; sem a permissão de pedir, fica apagado e a dica explica: "Você ainda não pode criar requisições: falta a permissão de pedir numa empresa e de criar num setor. Fale com o administrador.";
  - abaixo, a tabela no **estilo TOTVS** (decisão de 02/12/2026): uma **coluna fina de linha** à esquerda (`Largura.CabecalhoLinha` = 18, fundo `Cor.SuperficieSuave`, linha à direita), que afasta os dados da borda e mostra uma setinha laranja (`Icone.SetaDireita`, 10 px) na linha selecionada; o canto de cima no mesmo tom; e **linhas verticais** `Cor.Borda` entre as colunas, além das horizontais;
  - **estado vazio:** ícone num quadrado cinza de 46 px, título de 15 px SemiBold e texto de 14 px centralizados.
- **Telas pendentes:** área branca encostada nas bordas (sem o cartão tracejado), com a frase "Esta tela ainda não foi desenhada...".- Cada aba mantém a sua tela viva: filtros, rolagem e seleção continuam como estavam ao trocar de aba.
### 3.3 Comportamento

1. **Abrir:** pelo menu, pela pesquisa ou pelo botão Agenda. Se a tela **já estiver aberta**, só ativa a aba dela. Nunca abre uma cópia.
2. A aba nova entra no fim da linha e fica ativa. O módulo da aba ativa fica com o texto laranja na barra de módulos.
3. **Limite de 12 abas.** Ao tentar abrir a 13ª, aparece o aviso escuro "Limite de 12 abas. Feche uma aba para abrir outra."
4. **Fechar:** pelo "×", pelo **botão do meio do mouse** ou com **Ctrl+W**. Ao fechar a ativa, ativa a vizinha da esquerda; sem ela, a da direita; sem nenhuma, volta ao Início.
5. **Alterações não salvas** (`Alterada`): antes de fechar, aparece a confirmação (5.2).
6. **Início** desativa a aba atual e mostra o "SUPPLY"; as abas continuam abertas.
7. **Atalhos:** Ctrl+W fecha a aba, Ctrl+Tab vai para a próxima, Ctrl+Shift+Tab para a anterior, F5 atualiza e Ctrl+K abre a pesquisa.

### 3.4 Aviso escuro

Aparece no canto inferior direito da área de conteúdo (20 px da direita, 16 px acima do rodapé):
- fundo `Cor.Texto`, texto branco de 13 px, `Raio.Cartao` e `Sombra.Aviso`;
- padding 10 10 10 14 e um botão "×" de 24×24 com a dica "Fechar aviso".

Some depois de 5 segundos, ao trocar de aba ou pelo "×".

### 3.5 Tela pendente (padrão das telas "Em breve")

- O conteúdo fica centralizado, com largura máxima de 1240 e padding 24 28.
- Caminho "Módulo › Tela" (12 px), título de 26 px Normal e a descrição da tela (14 px, `#4B5260`).
- Cartão com altura mínima de 360, fundo branco, **borda tracejada** de 1 px `#C9CED6` e `Raio.Cartao`, com o texto centralizado "Esta tela ainda não foi desenhada. O conteúdo do processo aparece aqui." (15 px, `#3F4654`).
- **Só na compilação Debug:** botão "Simular uma alteração não salva" / "Salvar alterações", que liga e desliga a alteração da aba. Com ela ligada, aparece o aviso amarelo "Esta aba tem alterações não salvas (bolinha laranja ao lado do nome). Ao fechar, o sistema pede confirmação."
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
  - **sem texto digitado**, o grupo **SUGESTÕES** mostra Agenda, Solicitação de compra, Pedido de compra e Aprovação de pedidos;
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

## 4A. Janela de filtros (estilo TOTVS)

**Decisão de 01/12/2026.** Nas telas de lista, só a **busca** fica à vista. O ícone de **filtro** (botão de ferramenta) abre a janela de filtros.

- **Janela própria do Windows** (decisão de 01/12/2026: fora da janela principal, não um diálogo sobre ela): **vertical**, 520×760 (mínimo 460×520), redimensionável, centralizada na principal, com botão na barra de tarefas; contorno de 1 px `Cor.BordaForte`; barra de título de 48 px com "SUPPLY | ícone de filtro **Filtros** · ‹tela›" (arrasta a janela) e **Minimizar** e **Fechar** (hover só no ícone). Esc fecha. O sistema continua usável com ela aberta; pedir o filtro de novo para a mesma tela só traz a janela para a frente. Aplicar e Limpar fecham a janela.
- **Conteúdo:**
  - **tudo numa coluna**, com rolagem: "FILTROS SALVOS" (sem botão "+", decisão de 01/12/2026), com a lista numa caixa (cada filtro com nome e "por ‹autor›"; o selecionado em `Cor.PrimariaClara`); "Nome do filtro" com **Salvar filtro**/"Salvar alterações" e "Salvar como novo" logo abaixo; "Condições", **um cartão por condição** (Campo e Operador na primeira linha com o × à direita; o valor, ou os dois valores do "entre", na segunda); "+ Adicionar condição" (até 10);
  - **rodapé**: "Excluir" (só para quem pode) e "Limpar filtro" à esquerda; **Aplicar** (primário) à direita.- **Campos das listas de Requisições:** Status (igual/diferente), Empresa, Setor e Solicitante (contém/igual), Enviada em e Previsão (entre/igual/a partir de/até), Total estimado (entre/a partir de/até).
- **Filtro aplicado** (decisão de 01/12/2026): o **botão de filtro fica todo laranja** (fundo `Cor.Primaria`, ícone branco; hover `Cor.PrimariaEscura`), sem selo ao lado; a dica do botão mostra o filtro e as condições. "Limpar" (×) tira a busca e o filtro.
- **Filtros salvos** (tabela `saved_filters`, migração 0006): ficam disponíveis para **todos os usuários da empresa** naquela tela; só quem criou e os administradores alteram ou excluem; o nome é único por tela. A API valida as condições e as aplica no banco com parâmetros.

## 5. Diálogos

Todos usam a mesma camada `Cor.Overlay` sobre a janela inteira (OverlayHost), **sem desfoque**. O conteúdo fica centralizado na horizontal e preso ao alto.

### 5.1 Meu perfil (abre por "Bem-vindo de volta")

**Decisão de 01/12/2026:** abre numa **janela própria do Windows** (560×800, redimensionável na altura, botão na barra de tarefas), fora da principal, com barra de título "SUPPLY | Meu perfil", Minimizar e Fechar; o conteúdo rola e o rodapé (Sair da conta, Cancelar, Salvar alterações) fica fixo embaixo. Esc fecha. As medidas abaixo valem para o conteúdo.

O diálogo tem 520 px, margem superior de 72, `Raio.Cartao`, borda `Cor.Borda` e `Sombra.Dialogo`. Clicar fora ou apertar Esc fecha.

- **Cabeçalho** (padding 24 24 20, borda inferior):
  - círculo de 48 px `#FFEEE3` com o ícone de usuário laranja;
  - "Meu perfil" (19 px, SemiBold);
  - "‹nome› · ‹setor›" (14 px, `#4B5260`);
  - linha "Perfil: ‹cargo›" (14 px, sem pílula): "Perfil:" em `Cor.Texto` normal e o cargo (Administrador, Comprador...) em `Cor.Primaria` (decisão de 01/12/2026);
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
  - título: "Fechar a aba “‹título›”?";
  - texto: "Esta aba tem alterações que ainda não foram salvas. Se fechar agora, elas serão perdidas.";
  - botão: **Fechar sem salvar**.
- **Textos para várias abas:**
  - título: "Fechar as abas?";
  - texto: "A aba “X” tem alterações não salvas." ou "N abas têm alterações não salvas: A, B." seguido de "Se continuar, elas serão perdidas.";
  - botão: **Fechar mesmo assim**.
- **Teclas:** Esc cancela e Enter **não** confirma, para evitar perda acidental.
- **Fechar o SUPPLY** (decisão de 02/12/2026): o × da janela principal, o Alt+F4 e o fechar pela barra de tarefas abrem o mesmo diálogo, com três botões:
  - título: "Sair do SUPPLY?";
  - texto: "Você pode fechar o sistema ou sair da sua conta para entrar com outro usuário.";
  - botões: "Cancelar" e "Sair da conta" (secundários) e **Fechar o SUPPLY** (primário, laranja);
  - "Sair da conta" encerra a sessão e volta ao login. Quando o próprio app fecha a janela (sessão expirada ou saída pelo Meu perfil), não pergunta.

---

### 5.3 Cadastros › Usuários (decisão de 03/12/2026)

Só o papel **Administrador** abre (para os outros, "Sem acesso"); a API confere de novo em cada chamada.

- **Lista (aba):** a mesma moldura das listas de Requisições, sem cartão.
  - Barra: **+ Incluir** (Insert) · busca "Nome ou e-mail" (Enter) · pesquisar · limpar · abrir o selecionado (lápis).
  - Grade: Nome (seminegrito) · E-mail (login) · Grupo · Situação · Permissões · Último acesso.
  - Selo da situação: **Ativo** (verde), **Aguardando 1º acesso** (amarelo; ainda não trocou a senha temporária) e **Desativado** (cinza).
  - Permissões: "Todas (administrador)" ou "2 empresas · 1 setor · 3 ajustes" (ajustes = ações de tela diferentes do grupo).
  - Duplo clique ou Enter abre a ficha.
- **Ficha:** janela própria do Windows (1020×780, mínimo 680×520), com a barra escura como a da empresa.
  - À esquerda (210 px), as seções **Dados**, **Telas e ações** e **Empresas e setores** (botões de 38 px; a aberta tem fundo `Cor.PrimariaClara`, texto `Cor.PrimariaEscura` e traço laranja de 3 px à esquerda).
  - Rodapé: erro à esquerda · Cancelar · Cadastrar usuário / Salvar alterações.
  - **Dados:** nome completo, e-mail (login; só leitura depois de criado) e **Grupo** (Administrador, Comprador, Requisitante; antes "Papel").
    - Embaixo do grupo, uma caixa cinza explica tudo o que ele contempla: o resumo em seminegrito e uma linha por módulo com as telas e as ações (texto gerado de `Domain/Permissoes`).
  - Na alteração, a seção Acesso traz:
    - o último acesso;
    - "Acesso ativo", que a própria pessoa não desmarca;
    - **Alterar senha**: nova senha e confirmação (8+ caracteres, letras e números) e "Pedir para trocar a senha no próximo acesso" (marcado por padrão);
    - **Gerar senha temporária**, com a confirmação dentro da janela.
    - Os dois não aparecem para a própria pessoa, que troca a senha pelo Meu perfil.
  - **Telas e ações** (decisões de 03/12/2026: o grupo é o modelo, o usuário ajusta):
    - uma grade por módulo: Tela (com o que cada ação faz nas telas prontas) · Consultar · Incluir · Alterar · Excluir · Cancelar · Aprovar; só aparece a caixa da ação que existe na tela;
    - as caixas vêm marcadas pelo grupo; marcar ou desmarcar dá ou tira a ação só daquele usuário; a caixa diferente do grupo fica com fundo `Cor.PrimariaClara`;
    - no topo, a contagem de ajustes e **Voltar ao padrão do grupo**; trocar o grupo volta as caixas ao padrão do novo grupo;
    - Administrador: tudo marcado e travado. Usuários e Parametrização ficam fora da grade (exclusivos do Administrador);
    - sem Consultar, a tela fica "Sem acesso" no menu; nas telas prontas, a API confere a ação em cada chamada e os botões da ficha da requisição somem.
  - **Empresas e setores:** duas grades com caixas de marcação.
    - **Por empresa do grupo:** Código (laranja) · Empresa · sigla · Pedir · Comprar · Receber · Diretoria (decisão de 04/12/2026).
    - **Por setor:** Setor · Empresas ligadas · Criar · Ver o setor · Gestor.
    - Empresas e setores inativos aparecem com "(inativa)" ou "(inativo)".
    - Linha sem nenhuma marcação não é gravada.
    - Com o papel Administrador, um aviso amarelo explica que ele já tem tudo e que as marcações valem para os avisos do sino.
- **Senha temporária:** ao cadastrar ou gerar nova senha, o formulário dá lugar a:
  - "Senha temporária", com a senha em letra de largura fixa (22 px) numa caixa cinza;
  - o aviso "aparece só agora e não fica guardada";
  - os botões **Copiar senha** (vira "Copiada ✓") e **Concluir**. No cadastro novo, Concluir fecha a janela; na nova senha, volta ao formulário.
- **Caixa de marcação** (padrão do app): quadrado de 16 px, raio 4, borda `Cor.BordaCampo`.

### 5.4 Cadastros › Setores (decisão de 07/12/2026)

Antes os setores só eram cadastrados na versão web (Parametrização › Setores e permissões). Agora ficam em **Cadastros**, no grupo **Acesso**, logo abaixo de Usuários, com o ícone `Icone.Setor` (três caixas ligadas, como um organograma). Só o papel **Administrador** abre; a API confere de novo em cada chamada.

- **Lista (aba):** a mesma moldura de Cadastros › Usuários.
  - Barra: **+ Incluir** (Insert) · busca "Nome do setor" (Enter) · pesquisar · limpar · abrir o selecionado (lápis).
  - Grade: Setor (seminegrito) · Empresas (siglas) · Gestor (nomes, ou "Sem gestor") · Pessoas · Situação (selo **Ativo** verde ou **Inativo** cinza).
  - Duplo clique ou Enter abre a ficha.
- **Ficha:** janela própria do Windows, do mesmo tamanho e com a mesma moldura da ficha do usuário.
  - À esquerda, as seções **Dados** e **Pessoas**. Rodapé: erro à esquerda · Cancelar · Cadastrar setor / Salvar alterações.
  - **Dados:** nome do setor (2 a 80 caracteres, sem repetir no grupo), "Setor ativo" e a grade **Empresas do grupo** (Código · Empresa · sigla · Tem o setor). É preciso marcar ao menos uma empresa; num grupo com uma empresa ativa só, o setor novo já vem nela.
  - **Pessoas:** Pessoa · e-mail · Grupo · Criar · Ver o setor · Gestor. Aparecem as pessoas ativas e, num setor já gravado, também as desativadas que ainda estão nele ("(desativado)"). Linha sem nenhuma marcação não é gravada. Sem nenhum gestor marcado, um aviso amarelo explica que as requisições do setor vão direto para a Diretoria.
  - As marcações são as mesmas da seção Empresas e setores da ficha do usuário: mudar num lugar aparece no outro.
  - Ao passar o mouse, borda laranja.
  - Marcada: fundo e borda `Cor.Primaria` com ✓ branco de traço 2.
  - Desabilitada: fundo `Cor.CabecalhoTabela`.
- **Regras (API e domínio):**
  - O login é criado no Supabase Auth com a senha temporária e a troca é obrigatória no primeiro acesso.
  - Desativar bloqueia o login, e os dados continuam.
  - Ninguém se desativa nem tira o próprio papel de administrador, e a conta mantém ao menos um administrador ativo.
  - Usuário e permissões são gravados na mesma transação.

## 6. Login (janela de 1080×820, sem borda, fundo `Cor.FundoLogin`)

Decisão de 01/12/2026: o login segue o protótipo **exatamente**. O estilo TOTVS, testado no mesmo dia, foi descartado.

- **Janela:** contorno de 1 px `Cor.BordaForte`, sem redimensionar.
- **Topo** (padding 14 20 0 24):
  - à esquerda, "SUPPLY" (30 px, Bold, espaçamento -20, `Cor.Primaria`);
  - à direita, Minimizar e Fechar (44×44);
  - o topo (72 px) arrasta a janela.
- **Cartão central** (466 px, branco, `Raio.Cartao`, padding 28 28 24, centralizado na área livre):
  - **"Entrar"** (34 px, Normal);
  - um texto de 15 px `#4B5260`, com 14 de espaço acima: "Novo cadastro no SUPPLY? Solicite seu acesso via **ticket** ou via **WhatsApp**.":
    - as palavras em destaque são links laranja (SemiBold) que abrem o navegador;
    - as URLs vêm de `appsettings.json` (`Suporte:UrlTicket`, `Suporte:UrlWhatsApp`), nunca escritas no código;
    - sem URL configurada, o link continua laranja, como no protótipo, mas não abre nada.
  - **Login** (o e-mail do usuário) e **Senha**:
    - rótulo de 14 px, com 28 de espaço acima do primeiro, 24 acima do segundo e 8 abaixo de cada um;
    - campo de 46 px, fundo `#F3F4F6`, borda `#DDE1E6`, `Raio.Controle` e 15 px;
    - no foco, a borda fica em `Cor.Primaria`;
    - a senha tem um botão de olho (44×40) que alterna entre "Mostrar senha" e "Ocultar senha".
  - **"Esqueceu a senha?"** (link de 15 px, SemiBold, 24 abaixo da senha):
    - envia o link de redefinição para o e-mail digitado em Login (`/auth/recover`);
    - sem e-mail válido, pede "Digite seu e-mail no campo Login para receber o link de redefinição.".
  - **Mensagens** (16 acima de cada uma): o erro em `Cor.Perigo` e o aviso do link enviado em `Cor.SucessoTexto`. Quando o login falha, a senha é limpa e o cursor volta para ela;
  - **botão Entrar** (largura total, 46 px, 24 de espaço acima, `Cor.Primaria`, 16 px, SemiBold): fica desabilitado enquanto entra. Enter também entra;
  - **termos** (13 px, `#4B5260`, linha de 20, 18 acima): "Ao continuar, você aceita o Contrato do Usuário, a Política de Privacidade e a Política de Cookies do SUPPLY.". Os três nomes são links laranja (`Links:Contrato`, `Links:Privacidade`, `Links:Cookies`).
- **Rodapé** (padding 16 24 18, 13 px, `#4B5260`, centralizado):
  - "SUPPLY © ‹ano›" seguido de Contrato do Usuário · Política de Privacidade do SUPPLY · Diretrizes da Comunidade · Política de Cookies · Política de Direitos Autorais · Enviar feedback;
  - os links ficam em cinza, escurecem no hover e abrem as URLs de `appsettings.json` (`Links:Contrato`, `Privacidade`, `Diretrizes`, `Cookies`, `DireitosAutorais`, `Feedback`). Sem URL configurada, não abrem nada;
  - abaixo, com 10 de espaço, "Idioma ▾". Só existe pt-BR por enquanto.
- **"Manter conectado":** não aparece na tela. A sessão fica sempre salva neste computador.
- **Lógica:** fica no `LoginViewModel`, testado em `LoginViewModelTests`. O code-behind só cuida do foco, de minimizar, de fechar e de abrir o navegador.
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

- **Barra de rolagem simples (decisão de 01/12/2026), igual em todo o app:** área de 10 px, trilho `Cor.Fundo` arredondado e polegar de 6 px `Cor.Inativo` (hover `Cor.TextoTerciario`, arrastando `Cor.TextoSecundario`), sem setas.
- **Temas:** `Themes/Tokens.xaml`, `Themes/Icons.xaml` e `Themes/Controls.xaml`, que traz os botões primário, secundário, de perigo e de ícone, TextBox, PasswordBox, ComboBox, ScrollBar fina (polegar uniforme de 4 px, sem trilho, raio `Raio.PolegarRolagem`), ToolTip e o selo pílula.
- **Code-behind:** só o que for puramente visual, como minimizar a janela, rolar a linha de abas e o foco. Todo o resto fica nos ViewModels, com `[ObservableProperty]` e `[RelayCommand]`.
- **ViewModels e serviços:**
  - `ShellViewModel`: módulos, menu aberto, janelas, pesquisa, perfil e aviso;
  - `AbaViewModel`: `Id`, `Titulo`, `ModuloId`, `ModuloNome`, `Icone`, `Caminho`, `Ativa`, `Alterada` e `Conteudo` (telas com alterações implementam `ITelaComAlteracoes`);
  - `GerenciadorAbas`: `Abrir`, `Ativar`, `MostrarInicio`, `Proxima`, `Anterior`, `FecharAsync`, `FecharOutrasAsync` e `FecharTodasAsync`. Tem as regras da seção 3.3 e testes de unidade;
  - `CatalogoTelas`: a tabela da seção 2.3, com um `Func<object>` para cada tela pronta.
- **Linha de abas:** `ItemsControl` horizontal dentro de um `ScrollViewer` com a barra escondida; clique, botão do meio e "×" por `InputBindings` e comandos.
- **Conteúdo das abas:** um `ItemsControl` com `Grid` como painel e um `ContentControl` por aba, visível só na ativa, para as Views ficarem vivas.
- **OverlayHost:** um `Grid` na raiz da janela, acima de tudo, com um retângulo `Cor.Overlay` e o conteúdo do modal (pesquisa, perfil ou confirmação). Ele cobre também as barras.
- **Atalhos:** `InputBindings` na janela principal (Ctrl+K e Ctrl+W).
- **Versão no rodapé:** lida do assembly (`AssemblyInformationalVersion`), sem o sufixo `+hash`.
