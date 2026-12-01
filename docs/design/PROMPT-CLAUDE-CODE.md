# Pedido para o Claude Code: interface do SUPPLY

Use depois que o design do SUPPLY estiver revisado (menus e telas próprios). Copie a pasta `docs/design/` para o repositório e cole o bloco abaixo no Claude Code.

---

```
Vamos criar a interface do SUPPLY, aplicativo desktop em C# com WPF (.NET 10
LTS, MVVM com CommunityToolkit.Mvvm).

Antes de tudo, leia por completo:
- docs/design/ESPECIFICACAO-UI.md (documento principal)
- docs/design/tokens-referencia.xaml e docs/design/icones-referencia.xaml
- docs/design/prototipo/Navegacao.dc.html e docs/design/prototipo/Abas.dc.html
  (protótipo em HTML: só para conferir medidas, cores e textos; não copie
  esse código para o projeto)

Regras:
1. Nenhuma cor, raio ou tamanho escrito direto nas telas: tudo vem de
   Themes/Tokens.xaml, Themes/Controls.xaml e Themes/Icons.xaml.
2. Nada de lógica no code-behind, exceto o que for puramente visual.
3. Não adicione pacotes NuGet além do CommunityToolkit.Mvvm sem me perguntar.
4. Itens marcados com [REVISAR NO SUPPLY] na especificação: se ainda
   estiverem lá, pergunte antes de implementar.
5. Trabalhe em fases. Ao fim de cada fase: compile, rode os testes, me diga
   como abrir o app e PARE para eu conferir. Um commit por fase.

Fase 1 – Base visual: Tokens.xaml, Icons.xaml, Controls.xaml (botões
primário, secundário, perigo e ícone; TextBox, PasswordBox, ComboBox;
ScrollBar fina; ToolTip; etiqueta pílula) e uma galeria de estilos só em
Debug.
Fase 2 – Janela principal: janela sem borda (WindowChrome), barra de título
(SUPPLY, pesquisa 480x40, "Bem-vindo de volta, <nome>", minimizar e fechar),
barra de módulos com menus suspensos (seção 2.2) e o Início com "SUPPLY"
128px Light no centro.
Fase 3 – Abas em linha única (seções 3.1 e 3.4): ShellViewModel,
AbaViewModel, INavegacaoAbas; chips com fechar, "N abertas", arrastar para
reordenar, confirmar se houver alterações, manter o estado de cada aba,
atalhos.
Fase 4 – Pesquisa global (Ctrl+K, seção 4), camada escura dos modais,
Meu perfil e confirmação de fechar aba (seção 5).
Fase 5 – Tela de login (seção 6) e as telas de conteúdo do SUPPLY.

Comece pela Fase 1. Antes de escrever código, me mostre a lista de arquivos
que pretende criar.
```
