# Requisições: especificação para o Supply

4 de novembro de 2026 · versão 2, com as decisões confirmadas · revisada em 4/12/2026
(aprovação em duas etapas no envio, seção 5.1)

> Base: análise do legado em `docs/docs/requisicoes-plano.md`, código em
> `docs/legado/requisicao/` (só referência) e respostas da usuária de 4/11/2026.

## 1. Objetivo

Substituir o sistema PHP de requisição de compras: o colaborador pede, quem tem
alçada aprova, o comprador compra e o material é recebido item a item, com tudo
registrado. Mesmo processo para Engebag e Bag Cleaner, com os pedidos separados por
empresa. O Supply começa do zero, sem migrar dados do PHP.

## 2. Decisões

| Tema | Decisão |
| --- | --- |
| Empresas | Uma conta no Supply para o grupo, com **Engebag** e **Bag Cleaner** como empresas dentro dela. O usuário pode pedir pelas empresas a que tem acesso. |
| Processo | O mesmo para as duas empresas (o fluxo da Engebag); cada requisição pertence a uma empresa. |
| Produtos | Um catálogo próprio para o grupo, cadastrado pelo comprador. Cada produto diz se pode ser comprado pela Engebag, pela Bag Cleaner ou pelas duas. Sem integração com o TOTVS RM. |
| Acesso | Por **setor**: em cada setor, cada pessoa tem permissões (criar, aprovar, comprar, receber). Não há senha compartilhada. |
| Aprovação | **Desde 4/12/2026, no envio: gestor do setor e depois Diretoria, em qualquer valor (seção 5.1).** A regra abaixo vale só para a nova aprovação por compra acima do aprovado. Por faixa de valor, com limites definidos **por empresa** pelo Administrador: até o limite do comprador, ele mesmo aprova e compra; até o limite do gestor, aprova o gestor; acima, aprova **só o diretor**. Requisição de gestor vai direto ao diretor; requisição de diretor vai direto ao comprador, sem aprovação. |
| Compra acima do aprovado | Se o valor da compra passar do total aprovado, a requisição volta para **nova aprovação** pela faixa do novo valor. |
| Reprovação | A requisição volta ao solicitante, com o motivo, para corrigir e reenviar. |
| Recebimento | Feito pelo comprador (ou por quem tiver a permissão de receber), **item a item**. |
| Valor | Valor unitário estimado **obrigatório** em todo item; a alçada usa o total estimado. |
| Numeração | Não precisa seguir a série do PHP. |
| Migração | Nenhuma: começa do zero. |

## 3. Cadastros (Parametrização e Estoque)

**Empresas do grupo** (Parametrização): nome, sigla para a numeração (ex.: `ENG`,
`BAG`), CNPJ, logo (vai no PDF), ativa.

**Setores** (Parametrização): nome, empresa(s) em que existe, ativo. Ex.: T.I.,
Financeiro, Compras, Expedição, RH, TST, Operacional, Manutenção, PCP, Processo,
Qualidade, Recepção.

**Membros e permissões do setor**: uma pessoa pode estar em mais de um setor, com
permissões diferentes em cada um.

| Permissão | O que libera |
| --- | --- |
| Criar requisição | Criar, editar o rascunho, enviar, excluir o próprio rascunho, ver as próprias |
| Ver requisições do setor | Ver (sem editar) as requisições do setor, em qualquer status |
| Aprovar como gestor | Aprovar ou reprovar as requisições do setor na faixa do gestor |
| Aprovar como diretor | Aprovar ou reprovar as requisições do setor na faixa do diretor |
| Comprar | Fila de compras da empresa: aprovar na faixa do comprador, comprar, cancelar, devolver, alterar previsão, reabrir |
| Receber | Registrar e desfazer recebimentos |

O papel geral do Supply continua valendo: o Administrador (`ADMIN`) cadastra
empresas, setores, permissões e alçadas. Comprar e Receber valem para a empresa
inteira, e não só para um setor.

**Alçadas** (Parametrização), definidas **por empresa**:

| Faixa do total | Quem aprova | Exemplo |
| --- | --- | --- |
| Até o limite do comprador | O comprador (aprova e compra; não passa pelo gestor) | até R$ 500 |
| Acima do limite do comprador, até o limite do gestor | O gestor do setor | até R$ 10.000 |
| Acima do limite do gestor | Só o diretor | acima de R$ 10.000 |

Uma etapa só de aprovação por requisição: a faixa do total decide quem aprova.
**Substituído no envio em 4/12/2026** (seção 5.1); as alçadas continuam valendo na
nova aprovação por compra acima do aprovado.

**Catálogo de produtos** (Estoque › Produtos e serviços), **um só para o grupo**,
cadastrado pelo comprador: código interno (único no grupo), descrição, unidade de
medida, categoria, valor de referência (opcional, sugere o valor estimado), **empresas
que podem comprar** (Engebag, Bag Cleaner ou as duas; ao menos uma) e ativo. Produto inativo não aparece para novos pedidos e continua nas requisições
antigas.

## 4. A requisição

**Cabeçalho**

| Campo | Regra |
| --- | --- |
| Número | `SIGLA-NNNN/AA` (ex.: `ENG-0042/26`), sequência por empresa e ano, **nunca reaproveitada**. Gerado no **envio**; o rascunho aparece como "Rascunho", então não sobram números vagos. |
| Empresa | Escolhida na criação, entre as do usuário. Não muda depois. |
| Setor | O setor do solicitante em que ele pode criar; se tiver mais de um, ele escolhe. |
| Solicitante | Quem está logado. (No PHP dava para digitar outro nome; isso sai.) |
| Observação geral | Opcional, até 1.000 caracteres. |
| Total estimado | Soma de quantidade × valor unitário estimado dos itens; calculado, nunca digitado. |
| Total aprovado | O total estimado no momento da aprovação; é a referência para a compra. |
| Total da compra | Soma de quantidade × valor unitário da compra (informado pelo comprador ao comprar). |
| Previsão de chegada, data de chegada | Preenchidas por Compras e pelo Recebimento. |

**Itens**

| Campo | Regra |
| --- | --- |
| Produto | Do catálogo, por busca (3 letras do código ou da descrição), só os ativos que a empresa da requisição pode comprar. Traz o código, a descrição e a unidade. |
| Quantidade | Maior que zero, até 3 casas decimais. |
| Valor unitário estimado | Obrigatório, maior que zero (vem preenchido com o valor de referência, se houver). |
| Valor unitário da compra | Obrigatório na ação Comprar, maior que zero; começa com o valor estimado. |
| Data de necessidade | Obrigatória, hoje ou depois. |
| Equipamento | Opcional (no PHP era "0" quando não havia). |
| Marca / modelo / observação | Obrigatório, até 120 caracteres. |
| Local de uso | Obrigatório, até 60 caracteres. |
| Descrição de uso | Obrigatória, até 160 caracteres. |
| Foto | Opcional; JPG, PNG ou WEBP de até 5 MB, guardada em armazenamento privado (Supabase Storage) e aberta por link temporário. |
| Recebido | Calculado a partir dos recebimentos (seção 7). |

**Rascunhos**: no máximo 3 por usuário (configurável). Se já existe um rascunho
vazio daquela empresa, o sistema abre esse em vez de criar outro. Só o rascunho pode
ser excluído, e só pelo dono.

## 5. Ciclo de vida

Status: **Rascunho → Em aprovação → Aguardando compra → Comprada → Recebida
parcialmente → Concluída**, mais **Devolvida** e **Cancelada**.

- **Em aprovação** guarda quem deve aprovar: *gestor* ou *diretor*, conforme a faixa
  do total (seção 3). A faixa do comprador não passa por Em aprovação.
- **Devolvida** é o rascunho que voltou com motivo: o solicitante edita e reenvia.

| De | Para | Ação | Quem | Exige | Histórico |
| --- | --- | --- | --- | --- | --- |
| Rascunho ou Devolvida | Aguardando compra | Enviar | Solicitante | Ao menos 1 item válido; total até o limite do comprador | "Enviada (alçada do comprador)" + total |
| Rascunho ou Devolvida | Aguardando compra | Enviar | Diretor do setor | Ao menos 1 item válido; qualquer valor | "Enviada pelo diretor (sem aprovação)" + total |
| Rascunho ou Devolvida | Em aprovação (gestor) | Enviar | Solicitante | Total na faixa do gestor; solicitante não é gestor do setor | "Enviada" + total |
| Rascunho ou Devolvida | Em aprovação (diretor) | Enviar | Solicitante | Total acima do limite do gestor, **ou** solicitante é gestor do setor | "Enviada" + total |
| Em aprovação (gestor) | Aguardando compra | Aprovar | Gestor do setor | — | "Aprovada pelo gestor" + total aprovado |
| Em aprovação (diretor) | Aguardando compra | Aprovar | Diretor | — | "Aprovada pelo diretor" + total aprovado |
| Em aprovação | Devolvida | Reprovar | Quem deve aprovar | Motivo | "Reprovada por …. Motivo: …" |
| Aguardando compra | Comprada | Comprar | Comprador | Data da compra, previsão de chegada (hoje ou depois) e valor unitário da compra de cada item; total da compra até o total aprovado | "Comprada em … · previsão … · total …" |
| Aguardando compra | Em aprovação, ou a mesma | Comprar acima do aprovado | Comprador | Os mesmos dados; total da compra **acima** do total aprovado | "Valor da compra (…) acima do aprovado (…): nova aprovação". Na faixa do comprador, segue com ele; na do gestor ou do diretor, vai para quem aprova essa faixa |
| Aguardando compra | Devolvida | Devolver | Comprador | Motivo | "Devolvida por Compras. Motivo: …" |
| Aguardando compra, Em aprovação | Cancelada | Cancelar | Comprador | Motivo | "Cancelada. Motivo: …" |
| Comprada ou Recebida parcialmente | a mesma | Alterar previsão | Comprador | Nova data (hoje ou depois) e motivo | Motivo + previsão antiga e nova |
| Comprada | Aguardando compra | Reabrir | Comprador | Motivo; só se nada foi recebido (com recebimento, desfazer antes) | "Reaberta. Motivo: …"; limpa a previsão |
| Comprada ou Recebida parcialmente | Recebida parcialmente ou Concluída | Registrar recebimento | Recebedor | Quantidade e data por item | "Recebimento registrado" + itens |
| Concluída | Recebida parcialmente ou Comprada | Desfazer último recebimento | Recebedor | Motivo | Motivo + itens estornados |
| Cancelada | Em aprovação ou Aguardando compra | Reabrir | Comprador | Motivo | "Reaberta. Motivo: …" (a alçada é recalculada) |

Regras da máquina de status:

1. **Quem pede não aprova o próprio pedido**, com as exceções definidas pelo grupo:
   - gestor que pede: vai direto para o diretor;
   - diretor que pede: vai direto para o comprador (Aguardando compra), sem aprovação,
     em qualquer valor, inclusive se a compra sair acima do estimado;
   - comprador que pede: dentro do limite do comprador, ele mesmo compra (tem
     autonomia); acima, segue a faixa normal (gestor ou diretor).
2. Setor **sem gestor** cadastrado: a etapa do gestor vai para o diretor.
3. Ao reenviar uma Devolvida, a faixa é recalculada e a aprovação **recomeça**, porque
   o total pode ter mudado.
4. Na nova aprovação por compra acima do aprovado, a faixa é a do **total da compra**,
   e a aprovação vale para os valores informados pelo comprador. Depois de aprovada,
   a requisição volta a Aguardando compra, e o comprador conclui a compra.
5. A partir do envio, a requisição fica **bloqueada para edição**; mudar algo só
   devolvendo para o solicitante.
6. Toda volta (reprovar, devolver, cancelar, reabrir, alterar previsão, desfazer
   recebimento) exige motivo, e tudo vai para o histórico, que nunca é apagado.
7. Cada ação confere, no servidor: quem é o usuário, se ele tem a permissão naquele
   setor e empresa, e se o status atual permite. O `UPDATE` repete o status esperado,
   para duas pessoas não agirem ao mesmo tempo sobre a mesma requisição.
8. Saem do sistema os status soltos do PHP (Chegou, Inválido, Pendente, Visualizado,
   Corrigir) e o "Concluir direto" sem recebimento: toda conclusão passa pelo registro
   de chegada.

### 5.1 Aprovação em duas etapas (decisões de 4/12/2026)

No envio, no reenvio de uma Devolvida e na reabertura de uma Cancelada, a requisição
passa por **duas aprovações**, em qualquer valor, na EngeBag e na Bag Cleaner:

| Etapa | Status · etapa | Quem aprova | Aprovando, vai para |
| --- | --- | --- | --- |
| 1 | Em aprovação · `GESTOR` | Gestor (chefe) do setor | Em aprovação · `DIRETOR` |
| 2 | Em aprovação · `DIRETOR` | Diretoria **da empresa** (todos os setores) | Aguardando compra (fila de Compras) |

- **Diretoria é por empresa** (EngeBag, Bag Cleaner), marcada em Cadastros › Usuários junto
  com Pedir, Comprar e Receber (`business_unit_members.is_director`, migration 0009). Vale
  para todos os setores, inclusive os criados depois, e quem é Diretoria vê as requisições
  da empresa. A marcação "Diretor" por setor (`department_members.is_director`) deixou de
  ser usada (a coluna fica no banco, sem uso).
- **Sempre duas pessoas:** quem aprovou a etapa do gestor não aprova nem reprova pela
  Diretoria na mesma rodada, nem sendo administrador. Quem aprovou vem do histórico
  (`ManagerApprover`: o evento Em aprovação → Em aprovação da rodada atual).
- Quem pede não aprova o próprio pedido: **gestor que pede** vai direto à Diretoria;
  **setor sem gestor** também. **Quem é Diretoria e pede** vai direto a Compras, sem
  aprovação (decisão de 4/11 mantida). O limite do comprador não dispensa mais a aprovação no envio.
- Reprovar em qualquer etapa devolve ao solicitante (Devolvida) com o motivo; ele corrige
  e reenvia **mantendo o número**, e a aprovação recomeça pelo gestor.
- Cada decisão fica no histórico com quem, quando e a etapa ("Aprovada pelo gestor do
  setor. Segue para aprovação da Diretoria.", "Aprovada pela Diretoria. Liberada para
  Compras.", "Reprovada pela Diretoria. Motivo: …"). A ficha mostra a etapa atual.
- **Compra acima do aprovado** continua com **uma etapa só**, pela faixa do valor da
  compra (seção 3): aprovada, volta a Aguardando compra.
- Requisições que já estavam em andamento: as que aguardavam o gestor seguem para a
  Diretoria quando ele aprovar; as que já estavam em Aguardando compra ficaram como estavam.
- Reaproveita o status `EM_APROVACAO` e as etapas `GESTOR` e `DIRETOR`; a única migration
  é a 0009 (coluna da Diretoria por empresa).
  Regra pura em `Lifecycle.cs` / `lib/requisicoes/lifecycle.ts` (`SubmissionRoute`).

## 6. Visibilidade

| Quem | Vê |
| --- | --- |
| Solicitante | As próprias, em qualquer status |
| Com "Ver requisições do setor" | As do setor, em qualquer status (no PHP o departamento já via tudo) |
| Gestor e diretor | As do setor; na fila "Aprovações", só as que aguardam a sua etapa |
| Comprador e recebedor | Todas da empresa, a partir de Aguardando compra |
| Administrador | Todas |

Rascunho só o dono vê.

## 7. Recebimento

- Cada recebimento é um **lançamento** por item: quantidade, data da chegada e quem
  registrou. A quantidade recebida do item é a soma dos lançamentos.
- **Concluída** só quando **todo item** recebeu pelo menos a quantidade pedida
  (decidido por item, e não pela soma geral como no PHP). Com algum item recebido e
  outro faltando: **Recebida parcialmente**.
- Quantidade a mais é aceita, com aviso na tela e registro no histórico.
- A data de chegada da requisição é a data do lançamento que a concluiu.
- "Desfazer último recebimento" estorna o último lançamento (com motivo) e recalcula
  o status. Nada é apagado: o estorno também é um lançamento.
- "Receber tudo" preenche cada item com o que falta, numa data só.

## 8. Telas

| Menu | Tela | Padrão |
| --- | --- | --- |
| Compras › Requisições | Minhas requisições e as do setor, filtro por status, empresa, setor e período | Lista com filtros (`ListPage`) |
| Compras › Requisições › Nova | Janela em 3 etapas: Cabeçalho · Itens · Revisão e envio | Cadastro em janela (como o de fornecedor) |
| Ficha da requisição | Abre em janela: Itens · Histórico · Fotos, com as ações que a pessoa pode fazer naquele status | `RecordDialog` |
| Compras › Aprovações | O que aguarda a minha aprovação | Lista com ações por linha |
| Compras › Fila de compras | Aguardando compra, Comprada e Recebida parcialmente, por empresa | Lista com ações por linha |
| Logística › Recebimento | Compradas e parciais; janela de conferência por item | Lista + janela |
| Estoque › Produtos e serviços | Catálogo | Lista + cadastro |
| Parametrização › Empresas do grupo, Setores e permissões, Alçadas | Cadastros e limites | Lista + cadastro |

Junto: **PDF** da requisição (logo da empresa, cabeçalho, itens numerados, valores
e assinaturas de aprovação) e **aviso no sino** a cada mudança de status, para quem
precisa agir. E-mail fica para depois.

## 9. Entrega em fases

| Fase | Conteúdo | Pronto quando |
| --- | --- | --- |
| A · Base | Empresas do grupo, setores, membros e permissões, alçadas, catálogo de produtos | O Administrador monta a estrutura e o comprador cadastra produtos. **Feita em 4/11/2026** (migration 0002; falta testar logado). |
| B · Solicitante | Rascunho, itens com foto, envio, numeração, Minhas requisições, ficha com histórico | O colaborador faz tudo o que faz hoje. **Telas feitas em 4/11/2026** (Compras › Requisições; migration 0004; falta testar logado). |
| C · Aprovação | Fila de aprovações, aprovar e reprovar por alçada, devolução ao solicitante | Gestor e diretor aprovam no Supply. **Telas feitas em 5/11/2026** (Compras › Aprovações; sem migration nova; falta testar logado). |
| D · Compras | Fila de compras, comprar, cancelar, devolver, previsão, reabrir | Compras deixa o PHP. **Telas feitas em 6/11/2026** (Compras › Fila de compras; sem migration nova; falta testar logado). |
| E · Recebimento | Lançamentos por item, parcial e concluída, desfazer | Fluxo completo no Supply. **Feita em 6/11/2026** (Logística › Recebimento; migration 0005 aplicada; uma data de chegada por lançamento; falta testar logado). |
| F · Complementos | PDF, avisos no sino, previsões na Agenda | **Feita em 6/11/2026** (sem migration; PDF sem o logo da empresa por enquanto; falta testar logado). |

A máquina de status (seção 5) já é uma função pura com testes de cada transição,
permitida e proibida: `lib/requisicoes/lifecycle.ts` e `receipt.ts`.

## 10. Decisões confirmadas

Em 4/11/2026, pela usuária:

- Acima do limite do gestor aprova só o diretor; limites por empresa, definidos pelo Administrador.
- Gestor que pede manda direto ao diretor; diretor que pede manda direto ao comprador.
- Comprador tem autonomia para comprar até o limite dele, inclusive o próprio pedido.
- Compra acima do total aprovado volta para nova aprovação (exceto pedido de diretor).
- Setor sem gestor: a aprovação vai para o diretor.
- Comprar e Receber valem para a empresa inteira.
- Numeração gerada no envio; "concluir sem recebimento" sai; quantidade a mais é aceita com aviso.
- Catálogo único do grupo; cada produto diz quais empresas podem comprá-lo.
