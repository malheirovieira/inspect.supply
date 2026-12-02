# Requisições: análise do sistema PHP e plano para o Supply

4 de novembro de 2026

> Código legado de referência: `legado/requisicao/` (senhas removidas).
> Design do Supply: `docs/supply-design/`.

## Resumo

O sistema PHP é um **fluxo de requisição de compra interna**, do pedido do setor até a chegada do material. Ele atende duas empresas (Engebag e Bag Cleaner) e passa por quatro áreas: solicitante, gestor do setor, Compras e Recebimento, com a TI administrando.

Na prática: o colaborador monta uma requisição com itens puxados do cadastro de produtos do TOTVS RM e envia para Compras. Compras aprova (com data de previsão), cancela ou devolve. O Recebimento registra o que chegou, item a item, até concluir. Tudo fica num histórico e a requisição pode ser impressa em PDF.

O código tem cerca de 85 arquivos PHP (12,7 mil linhas, sem bibliotecas), em PHP 5.6, MySQL e Bootstrap. Muitas telas são cópias umas das outras, por empresa e por status, então o volume real de funcionalidade é bem menor do que o número de arquivos sugere.

## Perfis e acesso

São cinco perfis, mas só o solicitante tem login individual de verdade. Os demais entram por senha compartilhada ou são definidos por número de usuário direto no código.

| Perfil | O que faz | Como entra hoje |
| --- | --- | --- |
| Solicitante | Cria, edita e envia requisições; acompanha as suas | E-mail e senha próprios (só quem tem a flag `requisicao = 1`) |
| Gestor do setor | Vê as requisições abertas dos setores dele; um deles pode devolver para rascunho | Mesmo login do solicitante. Os gestores são os usuários 5, 24 e 35, com os setores escritos no código |
| Compras | Aprova como comprado, cancela, conclui, altera previsão, reabre | Senha compartilhada, que loga como um usuário fixo (6 ou 7) |
| Recebimento | Registra chegada total ou parcial, item a item; desfaz conclusão | Senha compartilhada, que loga como o usuário 10 |
| TI | Cadastra usuários e muda o status de qualquer requisição | Uma senha fixa no código, sem usuário |

Cada usuário tem uma empresa: Engebag, Bag Cleaner ou ambas. Isso define para quais empresas ele pode abrir requisição e quais ele vê nas listas.

Setores de cada gestor (hoje fixos no código):

- Usuário 5: T.I., Financeiro, Compras, Expedição
- Usuário 24: RH, TST
- Usuário 35: Operacional, Manutenção, PCP, Processo, Qualidade, Recepção (também pode devolver para Rascunho)

## Ciclo de vida

O fluxo da Engebag tem seis status e regras claras de transição. Esse é o desenho que o Supply deve copiar.

Status: **Rascunho → Aberto → Comprado → (Parcial) → Concluído**, mais **Cancelado**.

| De | Para | Ação | Quem | Exige | Grava no histórico |
| --- | --- | --- | --- | --- | --- |
| Rascunho | Aberto | Enviar | Solicitante | Ao menos 1 item | — |
| Aberto | Comprado | Comprar | Compras | Data de aprovação + data de previsão (não pode ser no passado) | "Comprado. Aprovado em dd/mm/aaaa" + previsão nova |
| Aberto | Cancelado | Cancelar | Compras | Motivo | "Cancelado. Motivo: …" |
| Aberto | Concluído | Concluir direto | Compras | — | "Concluído"; grava data de chegada = agora |
| Aberto | Rascunho | Devolver | Compras ou gestor 35 | Motivo opcional | "Retornado para Rascunho…"; quando feito por Compras, a data da requisição passa a ser a da devolução |
| Comprado ou Parcial | Comprado ou Parcial | Alterar previsão | Compras | Nova data + motivo | Motivo + previsão antiga e nova |
| Comprado ou Parcial | Aberto | Reabrir | Compras | Motivo | "Retornado para Aberto. Motivo: …"; limpa a previsão |
| Comprado ou Parcial | Parcial | Receber parte | Recebimento | Quantidade e data por item | "Recebimento parcial registrado" |
| Comprado ou Parcial | Concluído | Receber tudo | Recebimento | Quantidade e data por item, ou data de chegada total | "Recebimento total registrado" / "Chegada confirmada em …"; grava data de chegada |
| Concluído | Comprado | Desfazer conclusão | Recebimento | Motivo | Motivo; zera quantidades recebidas e limpa data de chegada |
| Concluído | Aberto | Reabrir | Compras | Motivo | Motivo; limpa data de chegada |
| Cancelado | Aberto | Reabrir | Compras | Motivo | Motivo |

Toda volta exige motivo e fica registrada no histórico. Na Bag Cleaner e na TI, hoje, qualquer status vai para qualquer outro, sem regra nem histórico.

Status legados soltos no código, fora do fluxo acima: **Chegou** (solicitante confirma chegada), **Inválido** (solicitante "refaz" para Aberto), **Pendente**, **Visualizado**, **Corrigir**.

## Funcionalidades por área

**Solicitante**

- Login por e-mail e senha, "esqueci a senha" (envia uma senha temporária por e-mail) e troca obrigatória da senha temporária no primeiro acesso.
- Nova requisição: escolhe a empresa. Departamento e solicitante vêm do cadastro do usuário, e o número é gerado automaticamente.
- Itens: busca o produto no TOTVS RM (digitando 3 ou mais letras do código ou do nome). Informa quantidade, unidade, data de necessidade, número do equipamento (opcional), marca/modelo/observação, local de uso, descrição de uso e uma foto. Pode editar e remover itens.
- Edita o solicitante e a observação geral enquanto a requisição é rascunho.
- Envia para Compras (exige ao menos um item), ou exclui o rascunho.
- Gera o PDF da requisição, com o logo da empresa.
- Minhas requisições, em cinco listas: Rascunhos, Abertas, Compradas, Concluídas e Canceladas. Cada uma tem busca por número e por item, paginação de 10, filtro de empresa (para quem tem as duas) e o histórico da requisição.

**Gestor do setor**

- Vê nas listas as requisições dos setores que gerencia. O gestor 35 pode devolver uma requisição aberta para rascunho.

**Compras (Engebag)**

- Abertas: busca por nome, número e período, ordenação por coluna e fotos dos itens. Ações: Comprado, Cancelado, Concluído ou Retornar para rascunho.
- Compradas: alterar a data de previsão (com motivo) ou reabrir (volta para Aberto).
- Concluídas e Canceladas: reabrir com motivo.

**Compras (Bag Cleaner)**

- Duas listas, Manutenção e Setores, com filtros. A troca de status é livre: escolhe-se qualquer status, sem regra, motivo ou histórico. É um fluxo bem mais simples que o da Engebag.

**Recebimento (só Engebag)**

- Compradas: registra a quantidade recebida e a data por item. O sistema decide sozinho entre Parcial e Concluído. Também pode confirmar a chegada total de uma vez.
- Minhas concluídas: devolver para Comprado com motivo, o que zera as quantidades recebidas.

**TI**

- Cadastrar, editar e excluir usuários.
- Listas por empresa, com troca livre de status de qualquer requisição.

## Regras de negócio

Estas são as regras que a versão nova precisa manter. Estão espalhadas pelo código, não documentadas em nenhum lugar.

1. **Numeração:** `Empresa-NNNN/AA` (ex.: `Engebag-0042/26`). A sequência é por empresa e reinicia a cada ano. Hoje ela reaproveita o menor número livre, então um rascunho excluído libera o número para outra requisição.
2. **Limite de rascunhos:** no máximo 3 rascunhos por usuário. Se já existe um rascunho vazio daquela empresa, o sistema manda continuar nele em vez de criar outro.
3. **Envio:** só envia com ao menos um item. Depois de enviada, a requisição fica bloqueada para edição.
4. **Dono:** só o dono (ou um admin) abre a tela de itens. Na lista, "minha" requisição é a criada por mim **ou** a que tem o meu nome como solicitante.
5. **Visibilidade:** além das próprias, o usuário vê as requisições abertas do seu departamento. Os gestores veem também as dos setores atribuídos a eles.
6. **Comprado:** exige data de aprovação e data de previsão de chegada, e a previsão não pode ser no passado.
7. **Cancelar, reabrir, alterar previsão, desfazer conclusão:** motivo obrigatório, gravado no histórico. A troca de previsão guarda a data antiga e a nova.
8. **Retornar para rascunho:** a data da requisição passa a ser a da devolução.
9. **Recebimento por item:** se a soma recebida alcança a soma pedida, a requisição vira Concluído e grava a data de chegada. Se não, vira Parcial.
10. **Requisição de manutenção:** uma flag e um nome de manutenção, que aparece no lugar do solicitante nas listas. A Bag Cleaner tem uma fila de Compras só para elas.
11. **Produtos por empresa:** a busca no RM filtra a coligada (1 = Engebag, 2 = Bag Cleaner), produtos ativos e códigos de 11 a 17.

## Dados e integrações

O modelo de dados é pequeno: quatro tabelas próprias no MySQL (`sistema_chamados`), mais a leitura de produtos do TOTVS RM.

| Tabela / sistema | Conteúdo | Campos principais |
| --- | --- | --- |
| `requisicao` | Cabeçalho | id (texto, ex. `Engebag-0042/26`), data, empresa, departamento, solicitante, observação, status, manutenção e nome da manutenção, previsão, data de chegada, criador, último a alterar |
| `requisicao_itens` | Itens | código e nome do produto, quantidade, unidade, data de necessidade, equipamento, marca/modelo/obs, local de uso, descrição de uso, foto, quantidade recebida, data do item |
| `requisicao_historico` | Linha do tempo | requisição, usuário, data, ocorrência, previsão antiga e nova |
| `usuarios` + `departamentos` | Pessoas | usuário, nome, e-mail, senha, tipo, empresa (`e`, `b`, `eb`), departamento, acesso ao módulo, senha temporária |
| TOTVS RM (SQL Server `CORPORERM`) | Catálogo de produtos, só leitura | `TPRODUTO` + `TPRODUTODEF`: código, nome fantasia, descrição, unidade |

- **E-mail:** PHPMailer via Gmail, usado só na recuperação de senha. Nenhuma etapa do fluxo avisa ninguém por e-mail.
- **PDF:** mPDF, com logo por empresa (Engebag, Bag Cleaner, e um Iraflex previsto).
- **Fotos:** gravadas em disco na pasta `uploads/itens`.
- A tabela de usuários é compartilhada com um "sistema de chamados" (o mesmo banco). Ou seja, existe outro sistema usando os mesmos usuários.

## Problemas encontrados

Há falhas de segurança sérias, e algumas valem corrigir no sistema atual antes mesmo da migração. A mais urgente: o código original contém senhas reais em texto (banco, Gmail e as senhas de acesso de Compras, Recebimento e TI). **Troque todas, principalmente a senha de app do Gmail.** (Na cópia em `legado/` elas foram substituídas por `***`.)

| Gravidade | Problema | Onde |
| --- | --- | --- |
| Crítica | Senhas do banco, do Gmail e de acesso gravadas no código | `config.php`, `enviar_email.php`, `*/salvar_senha.php` |
| Crítica | Telas sem nenhuma verificação de login: qualquer pessoa na rede muda o status de qualquer requisição ou exclui usuários | `ti/mudar_status.php`, `ti/gerenciar_usuarios.php`, `compras/bagcleaner/mudar_status_*.php` |
| Crítica | Qualquer usuário logado apaga qualquer requisição por um link | `marcar_inativo.php` |
| Alta | Qualquer usuário logado edita ou remove itens de requisição alheia, mesmo já enviada | `atualizar_item.php`, `remover_item.php`, `salvar_item.php`, `salvar_observacao.php` |
| Alta | Senhas com MD5, sem proteção contra tentativas, e acesso compartilhado em Compras, Recebimento e TI (não dá para saber quem fez o quê) | Login |
| Alta | A recuperação de senha troca a senha de qualquer e-mail conhecido, sem confirmação | `enviar_recuperacao.php` |
| Média | Usuário criado pela TI não consegue entrar: a TI grava a senha em bcrypt e o login compara MD5 | `ti/gerenciar_usuarios.php` × `salvar_email.php` |
| Média | Gestores e setores fixos por número de usuário, repetidos em várias telas | `visualizar_*.php` |
| Média | Status soltos e sem regra: Chegou, Pendente, Inválido, Visualizado e Corrigir aparecem no código, fora do fluxo principal | vários |
| Média | A numeração reaproveita números de rascunhos excluídos | `nova_requisicao.php` |
| Baixa | Link para uma tela que não existe no pacote (`nova_requisicao_manutencao.php`), erros técnicos exibidos na tela, ações feitas por link (GET) e sem proteção CSRF, fuso horário ajustado à mão | vários |

## Como fica no Supply

O sistema inteiro vira **Requisições**, dentro do menu Compras, com o Recebimento em Estoque. As telas seguem os padrões já desenhados: lista com barra de filtros, cadastro em janela por etapas e histórico.

| Hoje (PHP) | No Supply | Padrão de tela |
| --- | --- | --- |
| `nova_requisicao.php` + `adicionar_item.php` | Compras › Nova requisição | Cadastro em janela: 1 Cabeçalho · 2 Itens · 3 Revisão e envio |
| `minhas_requisicoes.php` + 5 listas `visualizar_*` | Compras › Minhas requisições (uma lista só, com filtro de status) | Lista com filtros |
| Listas filtradas por gestor | Compras › Requisições do meu setor | A mesma lista, com outro filtro |
| `compras/engebag/*` + `compras/bagcleaner/*` | Compras › Fila de compras (uma fila só, com filtro de empresa e de manutenção) | Lista com ações em lote e por linha |
| `recebimento/engebag/*` | Estoque › Recebimento | Lista + janela de conferência por item |
| `detalhes_requisicao.php` + histórico | Ficha da requisição (abre em janela) | Abas: Itens · Histórico · Anexos |
| `gerar_pdf.php` | Botão Imprimir/PDF na ficha | PDF |
| `ti/gerenciar_usuarios.php`, gestores fixos | Parametrização › Usuários e perfis, Departamentos, Empresas | Lista + cadastro |
| Busca no RM | Parametrização › Integrações › TOTVS RM | Configuração |
| Login, senha temporária | Tela Entrar do Supply | Já desenhada |

Dois ganhos aparecem de graça com os módulos que já existem: as previsões de chegada aparecem na **Agenda**, e a **Sia** responde perguntas como "onde está a requisição 0042?".

As 15 listas de hoje, quase iguais, viram 3: Minhas requisições, Fila de compras e Recebimento. Os filtros substituem as cópias por status e por empresa.

## O que fica mais completo

O comportamento continua o mesmo; o que muda é que regras fixas no código viram configuração, e cada ação passa a ter dono e registro.

**Obrigatório (corrige o que está quebrado)**

- Login individual para todos, com perfis e permissões por ação. Fim das senhas compartilhadas.
- Senhas com hash moderno, bloqueio após várias tentativas e recuperação por link com validade.
- Toda ação checa no servidor: quem é o usuário, se ele pode fazer aquilo e se o status atual permite.
- Uma máquina de status única, a mesma para as duas empresas. Os status soltos são eliminados ou mapeados.
- Numeração sem reaproveitar número. Rascunho excluído deixa o número vago.
- Segredos fora do código, em variáveis de ambiente.

**Configuração no lugar de código**

- Gestores e setores, empresas e coligadas do RM, e faixas de produto, todos cadastráveis em Parametrização.
- Limite de rascunhos e campos obrigatórios do item configuráveis por empresa.
- Multiempresa de verdade: cada cliente do Supply com seus dados isolados.

**Novos recursos (sugestões)**

- Avisos por e-mail e no sino: enviada, comprada, previsão alterada, chegou, cancelada.
- Aprovação do gestor antes de Compras, opcional por setor ou por valor.
- Vínculo com fornecedor e pedido de compra, aproveitando o módulo Fornecedores.
- Várias fotos e anexos por item, guardados em armazenamento de arquivos e não no disco do servidor.
- Indicadores em Gestão: tempo médio de compra, previsões atrasadas, requisições por setor.
- Exportar as listas para Excel.
- Duplicar uma requisição anterior.

## Plano em fases

Sete fases (0 a 6), cada uma entregando algo que funciona de ponta a ponta. Comece pela base que todas as outras usam. Tamanhos relativos: P (pequena), M (média), G (grande).

1. **Fase 0: preparar (P).** Trocar as senhas expostas e fechar as telas sem login no sistema atual. Exportar o banco para servir de base da migração e confirmar as dúvidas do fim deste documento.
2. **Fase 1: base (M).** Empresas, departamentos, usuários com perfis e permissões, login e recuperação de senha. Conector do TOTVS RM com busca de produtos por coligada.
    - Entrega: login no Supply e busca de produto do RM funcionando.
3. **Fase 2: requisição do solicitante (G).** Criar requisição com numeração, itens com foto, rascunho (limite e reaproveitamento), envio, Minhas requisições com filtros, ficha com histórico e PDF.
    - Entrega: o solicitante faz tudo o que faz hoje.
4. **Fase 3: Compras (M).** Fila única das duas empresas, ações Comprado (aprovação e previsão), Cancelar, Concluir, Devolver, Alterar previsão e Reabrir, todas com motivo e histórico. Visão do gestor por setor.
    - Entrega: Compras deixa o sistema antigo.
5. **Fase 4: Recebimento (M).** Conferência por item com quantidade e data, Parcial ou Concluído automático, desfazer conclusão. Previsões na Agenda.
    - Entrega: o fluxo completo roda no Supply.
6. **Fase 5: migração e virada (M).** Importar usuários, requisições, itens, histórico e fotos. Mapear os status antigos para os novos, rodar em paralelo por uma ou duas semanas e desligar o PHP.
7. **Fase 6: melhorias (contínua).** Avisos, aprovação do gestor, vínculo com fornecedor e pedido, indicadores e exportação, na ordem que fizer mais sentido para o negócio.

Antes da Fase 2, vale escrever a máquina de status (seção Ciclo de vida) como especificação e testes automáticos. É ela que garante que o Supply "funciona da mesma forma".

## Dúvidas para confirmar

- [ ] Qual a stack do Supply (framework, linguagem do back-end e banco)?
- [ ] Os clientes do Supply também usam TOTVS RM, ou a busca de produtos precisa servir outros ERPs e um cadastro próprio?
- [ ] Os status Chegou, Pendente, Inválido, Visualizado e Corrigir ainda aparecem no banco? Se sim, para qual status novo cada um migra?
- [ ] A Bag Cleaner deve passar a seguir o mesmo fluxo da Engebag (motivo obrigatório, previsão, recebimento por item)?
- [ ] O fluxo de requisição de manutenção (`nova_requisicao_manutencao.php`) existe em outro lugar? Não veio no pacote.
- [ ] O histórico e as requisições antigas precisam ser migrados, ou o Supply começa do zero com o PHP só para consulta?
- [ ] A numeração precisa seguir a mesma série de hoje (continuar do último número de 2026)?
- [ ] O "sistema de chamados" que divide a tabela de usuários também vai para o Supply ou para o Talent?
