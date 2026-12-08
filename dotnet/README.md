# Inspect Supply: versão desktop em C#

Reescrita do Supply como app desktop para Windows. Vai substituir a versão web (Next.js) quando estiver completa. Até lá, as duas usam o **mesmo banco** (Postgres do Supabase), então tudo o que uma grava a outra enxerga.

## Arquitetura

```
App desktop (WPF)  ──HTTPS──▶  API (ASP.NET Core)  ──▶  Postgres do Supabase
   sem segredos                 guarda as chaves          RLS ligado, sem políticas
                                valida token + regras ──▶  Supabase Auth e Storage
```

O app desktop **nunca** fala direto com o banco nem com o Supabase. Qualquer chave dentro do instalador poderia ser extraída, e o Supply é multiempresa. A API segue as mesmas regras fixas do `CLAUDE.md`:

1. Quem é o usuário: o token do Supabase Auth é validado em toda chamada (`SessionFilter`).
2. Se ele tem permissão naquele registro: as permissões são carregadas do banco a cada ação.
3. Se o status permite a ação: `Lifecycle.Decide`, uma função pura e testada. O `UPDATE` repete o status esperado no `WHERE`.

`companyId`, `userId` e `role` vêm só da sessão. O histórico e os avisos são gravados na mesma transação.

| Projeto | O que tem |
| --- | --- |
| `src/InspectSupply.Domain` | Regras puras, portadas de `lib/requisicoes/*.ts` (status, alçadas, itens, compra, recebimento, avisos), e os contratos JSON |
| `src/InspectSupply.Api` | API: login pelo Supabase Auth, sessão, consultas e ações das Requisições, avisos do sino |
| `src/InspectSupply.Desktop` | App WPF: login, troca de senha, Requisições, Aprovações, Fila de compras, Recebimento, Usuários e Setores |
| `tests/InspectSupply.Domain.Tests` | 71 testes das regras (porte de `tests/unit/requisicoes*.test.ts`) |

## Pré-requisito

.NET SDK 10.

## Configurar a API (uma vez)

Os segredos ficam no `dotnet user-secrets`, fora do repositório. Os valores são os mesmos do `.env.local` da versão web:

```powershell
cd dotnet/src/InspectSupply.Api
dotnet user-secrets init
dotnet user-secrets set SUPABASE_URL "https://<projeto>.supabase.co"
dotnet user-secrets set SUPABASE_ANON_KEY "<chave pública>"
dotnet user-secrets set SUPABASE_SERVICE_ROLE_KEY "<chave secreta>"
dotnet user-secrets set DATABASE_URL "<a mesma DATABASE_URL da web>"
# Só se o projeto Supabase ainda usar a chave JWT legada (HS256):
# dotnet user-secrets set SUPABASE_JWT_SECRET "<jwt secret>"
```

Em produção, use variáveis de ambiente com esses mesmos nomes.

## Rodar

```powershell
cd dotnet
dotnet run --project src/InspectSupply.Api        # API em http://localhost:5180
dotnet run --project src/InspectSupply.Desktop    # app desktop (outro terminal)
dotnet test                                       # testes das regras
```

O endereço da API que o app usa fica em `src/InspectSupply.Desktop/appsettings.json` (`ApiUrl`) ou na variável `SUPPLY_API_URL`.

## Rotas da API

| Rota | Para |
| --- | --- |
| `POST /auth/login`, `/auth/refresh`, `/auth/recover`, `/auth/logout`, `/auth/password` | Login, renovação, link de senha, saída e troca de senha |
| `GET /me` | Sessão + o que aparece no menu |
| `GET /requisicoes`, `/aprovacoes`, `/compras/fila`, `/logistica/recebimento` | Listas (`?q=` e `?status=`) |
| `GET /requisicoes/pendentes`, `/requisicoes/recusadas`, `/entregas` | Pedidos pendentes, Pedidos recusados e Acompanhamento de entregas, no escopo de cada pessoa |
| `GET /requisicoes/opcoes`, `GET /requisicoes/{id}`, `GET /requisicoes/{id}/produtos?q=` | Nova requisição, ficha e busca de produto |
| `POST /requisicoes`, `PUT …/observacao`, `POST …/itens` (multipart), `DELETE …/itens/{itemId}`, `DELETE /requisicoes/{id}`, `POST …/enviar` | Solicitante |
| `POST …/aprovar`, `…/reprovar` (devolver para correção), `…/recusar` (encerra) | Gestor e Diretoria; o corpo traz a etapa vista (`stage`): se mudou, a resposta avisa que já foi decidida |
| `POST …/comprar`, `…/devolver`, `…/cancelar`, `…/previsao`, `…/reabrir` | Compras |
| `POST …/receber`, `…/desfazer-recebimento` | Recebimento |
| `GET /notificacoes`, `POST /notificacoes/{id}/lida` | Sino |
| `GET /usuarios`, `/usuarios/opcoes`, `/usuarios/{id}`, `POST /usuarios`, `PUT /usuarios/{id}`, `POST`/`PUT /usuarios/{id}/senha` | Cadastros › Usuários (só administrador) |
| `GET /setores`, `/setores/opcoes`, `/setores/{id}`, `POST /setores`, `PUT /setores/{id}` | Cadastros › Setores (só administrador) |

## Ainda não portado da versão web

- Parametrização: alçadas das empresas do grupo.
- Catálogo de produtos (Estoque › Produtos e serviços).
- PDF da requisição, Agenda, Fornecedores, Supply News e Assistente.
- O link de "esqueci a senha" ainda abre a página de redefinição da versão web.
- Instalador (MSIX ou Inno Setup) e publicação da API.
