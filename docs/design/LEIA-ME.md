# SUPPLY: pacote de design da interface

O SUPPLY é o sistema de **compras** da EngeBag, um aplicativo **desktop em C# (WPF)**. Atende Compras, Estoque, Logística, Recebimento, Cadastros e Relatórios. **Não tem produção nem entrada de notas fiscais.**

## O que tem aqui

| Caminho | Conteúdo |
|---|---|
| `docs/design/prototipo/*.dc.html` + `canvas.json` | Protótipo interativo no formato do Claude Design. **É a referência atual da interface.** |
| `docs/design/ESPECIFICACAO-UI.md` | Especificação da interface, **revisada em 01/12/2026** (janelas internas, laranja, raios novos e os módulos do SUPPLY). Em caso de conflito, vale o protótipo. |
| `docs/design/tokens-referencia.xaml` | Base para `Themes/Tokens.xaml`, **revisada em 01/12/2026** com os valores da tabela abaixo. |
| `docs/design/icones-referencia.xaml` | Base para `Themes/Icons.xaml` (ícones de traço fino), com os ícones de Compras, Maximizar, Restaurar, usuário, olho e enviar foto. |
| `PROMPT-NOVO-CHAT.md` | Mensagem pronta para abrir este pacote em outro chat e continuar o design. |
| `docs/design/PROMPT-CLAUDE-CODE.md` | Pedido em fases para o Claude Code construir o app em WPF. |

## Telas do protótipo (canvas)
1. **Entrar** (`Main.dc.html`): login e senha.
2. **Início** (`Inicio.dc.html`): fundo com "SUPPLY", sem janela na frente.
3. **Janela Agenda** (`TelaAgenda.dc.html`).
4. **Meu perfil** (`PerfilMenu.dc.html`).

Componentes usados pelas telas:
- `Navegacao.dc.html`: barra de título, barra de módulos, menus e pesquisa global (Ctrl+K);
- `Abas.dc.html`: gerenciador de janelas, rodapé e confirmações (o nome do arquivo ficou "Abas", mas agora são janelas);
- `Agenda.dc.html`: conteúdo da Agenda.

## Decisões desta versão
- **Telas em abas (decisão de 01/12/2026, substitui as janelas):** cada tela abre numa aba na linha abaixo da barra de módulos; abrir uma tela já aberta ativa a aba dela; limite de 12; Ctrl+W fecha, Ctrl+Tab troca. Detalhes em `ESPECIFICACAO-UI.md`, seção 3.
- ~~Telas em janelas~~ (versão anterior do protótipo): cada tela abre numa janela própria por cima do sistema, com Voltar (fecha e volta à anterior), Minimizar, Maximizar/Restaurar e Fechar. A janela pode ser arrastada pelo topo e redimensionada pelo canto. Abrir uma tela já aberta traz a janela para a frente. Limite de 12 janelas. "Início" minimiza todas.
- **Módulos:** Compras, Estoque, Logística, Recebimento, Cadastros, Relatórios e Parametrização. Todas as telas dos menus estão **pendentes de desenvolvimento** (selo "Em breve"); só a Agenda tem conteúdo de exemplo.
- **Rodapé:** branco; à esquerda "© 2026 Tecnologia da Informação EngeBag", à direita "Versão 0.1.1".
- **Cor única:** Laranja Neon **#FF5C00** em botões, contornos de foco, seleções e no módulo aberto (só texto laranja, sem caixa).
- **Passar o mouse** na pesquisa e nos menus: fundo cinza claro **#F0F2F5**, texto escuro. Barra de pesquisa com fundo **#F5F6F8** e contorno cinza claro.

## Valores para atualizar os tokens
| Item | Antes | Agora |
|---|---|---|
| Cor principal | #195AB4 | #FF5C00 |
| Cor principal escura (hover de link) | #12458C | #D94E00 |
| Fundo de seleção claro | #E8F0FB | #FFEEE3 |
| Hover de menus e pesquisa | — | #F0F2F5 |
| Raio de botões e campos | 2 px | 6 px |
| Raio de menus e listas | 4 px | 8 px |
| Raio de cartões e diálogos | 6 px | 10 px |
| Raio das janelas | — | 12 px |

Todos os clientes, pedidos e compromissos do protótipo são **dados inventados**.
