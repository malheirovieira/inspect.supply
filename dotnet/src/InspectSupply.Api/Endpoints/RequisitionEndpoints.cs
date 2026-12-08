using Npgsql;
using InspectSupply.Domain.Filtros;
using InspectSupply.Api.Infra;
using InspectSupply.Api.Requisicoes;
using InspectSupply.Domain.Contracts;
using InspectSupply.Domain.Requisicoes;
using InspectSupply.Domain.Permissoes;
using static InspectSupply.Api.Requisicoes.RequisitionQueries;
using P = InspectSupply.Domain.Permissoes.Permissoes;

namespace InspectSupply.Api.Endpoints;

// Rotas das Requisições. A sessão vem do SessionFilter; a permissão da tela e da ação
// (grupo + ajustes do usuário) vem do RequirePermissao; empresa, setor e status são
// conferidos em RequisitionCommands (ações) e RequisitionQueries (leitura).
public static class RequisitionEndpoints
{
    private static async Task<(Session Session, Membership Member, Scopes Scopes)> ViewerAsync(HttpContext http, RequisitionQueries queries)
    {
        var s = http.GetSession();
        var member = await queries.LoadMembershipAsync(s.CompanyId, s.UserId, s.Role);
        return (s, member, Access.ViewScopes(s.UserId, s.Role, member));
    }

    private static async Task<IResult> ListAsync(HttpContext http, RequisitionQueries queries, NpgsqlDataSource db, ListKind kind, string? q, string? status, string? filtro)
    {
        // filtro: JSON com as condições da janela de filtros, validado antes de chegar ao SQL.
        IReadOnlyList<Condicao>? condicoes = null;
        if (!string.IsNullOrWhiteSpace(filtro))
        {
            try { condicoes = System.Text.Json.JsonSerializer.Deserialize<List<Condicao>>(filtro, System.Text.Json.JsonSerializerOptions.Web); }
            catch (System.Text.Json.JsonException) { return Results.BadRequest(ActionResult.Fail("Filtro inválido.")); }
            if (Filtros.Validar(Filtros.CamposRequisicoes, condicoes) is { } erro) return Results.BadRequest(ActionResult.Fail(erro));
        }
        var (s, member, scopes) = await ViewerAsync(http, queries);
        // As listas mostram só a empresa selecionada no topo (botão da empresa).
        Guid? empresa;
        await using (var conn = await db.OpenConnectionAsync(http.RequestAborted)) empresa = await EmpresasEndpoints.SelecionadaAsync(conn, s);
        return Results.Ok(await queries.ListAsync(s.CompanyId, scopes, member, new ListQuery(kind, q, status, Filtro: condicoes, Empresa: empresa)));
    }

    public static void MapRequisitions(this WebApplication app)
    {
        // ---- Leitura ----
        app.MapGet("/requisicoes", (HttpContext http, RequisitionQueries queries, NpgsqlDataSource db, string? q, string? status, string? filtro) => ListAsync(http, queries, db, ListKind.Visible, q, status, filtro)).RequireSupplySession().RequirePermissao((P.Requisicoes, Acao.Consultar));
        app.MapGet("/aprovacoes", (HttpContext http, RequisitionQueries queries, NpgsqlDataSource db, string? filtro) => ListAsync(http, queries, db, ListKind.Approvals, null, null, filtro)).RequireSupplySession().RequirePermissao((P.AprovacaoCompras, Acao.Consultar));
        app.MapGet("/compras/fila", (HttpContext http, RequisitionQueries queries, NpgsqlDataSource db, string? q, string? status, string? filtro) => ListAsync(http, queries, db, ListKind.PurchaseQueue, q, status, filtro)).RequireSupplySession().RequirePermissao((P.PedidoCompra, Acao.Consultar));
        app.MapGet("/logistica/recebimento", (HttpContext http, RequisitionQueries queries, NpgsqlDataSource db, string? q, string? status, string? filtro) => ListAsync(http, queries, db, ListKind.ReceiptQueue, q, status, filtro)).RequireSupplySession().RequirePermissao((P.ConferenciaFisica, Acao.Consultar));

        // Pedidos pendentes, Pedidos recusados e Acompanhamento de entregas (pedido de 08/12/2026):
        // listas de consulta, cada pessoa no escopo dela (próprias, setor, Diretoria, Compras).
        app.MapGet("/requisicoes/pendentes", (HttpContext http, RequisitionQueries queries, NpgsqlDataSource db, string? q, string? filtro) => ListAsync(http, queries, db, ListKind.Pending, q, null, filtro)).RequireSupplySession().RequirePermissao((P.Requisicoes, Acao.Consultar));
        app.MapGet("/requisicoes/recusadas", (HttpContext http, RequisitionQueries queries, NpgsqlDataSource db, string? q, string? filtro) => ListAsync(http, queries, db, ListKind.Rejected, q, null, filtro)).RequireSupplySession().RequirePermissao((P.Requisicoes, Acao.Consultar));
        app.MapGet("/entregas", (HttpContext http, RequisitionQueries queries, NpgsqlDataSource db, string? q, string? status, string? filtro) => ListAsync(http, queries, db, ListKind.Deliveries, q, status, filtro)).RequireSupplySession().RequirePermissao((P.Entregas, Acao.Consultar));

        app.MapGet("/requisicoes/opcoes", async (HttpContext http, RequisitionQueries queries) =>
        {
            var (s, member, _) = await ViewerAsync(http, queries);
            return Results.Ok(await queries.RequestOptionsAsync(s.CompanyId, member));
        }).RequireSupplySession().RequirePermissao((P.Requisicoes, Acao.Incluir));

        app.MapGet("/requisicoes/{id:guid}", async (Guid id, HttpContext http, RequisitionQueries queries, PermissoesUsuario permissoes, CancellationToken ct) =>
        {
            var (s, member, scopes) = await ViewerAsync(http, queries);
            var detail = await queries.GetAsync(s.CompanyId, scopes, member, id, ct, await permissoes.DaSessaoAsync(s));
            return detail is null ? Results.NotFound() : Results.Ok(detail);
        }).RequireSupplySession().RequirePermissao((P.Requisicoes, Acao.Consultar), (P.AprovacaoCompras, Acao.Consultar), (P.PedidoCompra, Acao.Consultar), (P.ConferenciaFisica, Acao.Consultar), (P.Entregas, Acao.Consultar));

        app.MapGet("/requisicoes/{id:guid}/produtos", async (Guid id, string? q, HttpContext http, RequisitionCommands commands) =>
            Results.Ok(await commands.SearchProductsAsync(http.GetSession(), id, q))).RequireSupplySession().RequirePermissao((P.Requisicoes, Acao.Incluir), (P.Requisicoes, Acao.Alterar));

        // ---- Solicitante ----
        app.MapPost("/requisicoes", async (CreateDraftRequest input, HttpContext http, RequisitionCommands c) =>
            Results.Ok(await c.CreateDraftAsync(http.GetSession(), input))).RequireSupplySession().RequirePermissao((P.Requisicoes, Acao.Incluir));

        app.MapPut("/requisicoes/{id:guid}/observacao", async (Guid id, NotesRequest input, HttpContext http, RequisitionCommands c) =>
            Results.Ok(await c.SaveNotesAsync(http.GetSession(), id, input.Notes))).RequireSupplySession().RequirePermissao((P.Requisicoes, Acao.Incluir), (P.Requisicoes, Acao.Alterar));

        // multipart/form-data: itemId (vazio = novo), productId, quantity, unitPrice, needDate,
        // equipment, brandModel, useLocation, useDescription, photo (arquivo) e removePhoto ("1").
        app.MapPost("/requisicoes/{id:guid}/itens", async (Guid id, HttpRequest request, HttpContext http, RequisitionCommands c, CancellationToken ct) =>
        {
            if (!request.HasFormContentType) return Results.BadRequest();
            var form = await request.ReadFormAsync(ct);
            string Get(string key) => form[key].ToString();
            Guid? itemId = Guid.TryParse(Get("itemId"), out var parsed) ? parsed : null;
            var input = new ItemInput(Get("productId"), Get("quantity"), Get("unitPrice"), Get("needDate"), Get("equipment"), Get("brandModel"), Get("useLocation"), Get("useDescription"));

            RequisitionCommands.PhotoUpload? photo = null;
            if (form.Files.GetFile("photo") is { Length: > 0 } file)
            {
                if (file.Length > Items.PhotoMaxBytes)
                    return Results.Ok(ActionResult.Fail("A foto precisa ter até 5 MB.", new Dictionary<string, string> { ["photo"] = "A foto precisa ter até 5 MB." }));
                using var buffer = new MemoryStream();
                await file.CopyToAsync(buffer, ct);
                photo = new RequisitionCommands.PhotoUpload(file.ContentType, buffer.ToArray());
            }
            return Results.Ok(await c.SaveItemAsync(http.GetSession(), id, itemId, input, photo, Get("removePhoto") == "1", ct));
        }).RequireSupplySession().RequirePermissao((P.Requisicoes, Acao.Incluir), (P.Requisicoes, Acao.Alterar)).DisableAntiforgery();

        app.MapDelete("/requisicoes/{id:guid}/itens/{itemId:guid}", async (Guid id, Guid itemId, HttpContext http, RequisitionCommands c, CancellationToken ct) =>
            Results.Ok(await c.RemoveItemAsync(http.GetSession(), id, itemId, ct))).RequireSupplySession().RequirePermissao((P.Requisicoes, Acao.Incluir), (P.Requisicoes, Acao.Alterar));

        app.MapDelete("/requisicoes/{id:guid}", async (Guid id, HttpContext http, RequisitionCommands c, CancellationToken ct) =>
            Results.Ok(await c.DeleteDraftAsync(http.GetSession(), id, ct))).RequireSupplySession().RequirePermissao((P.Requisicoes, Acao.Excluir));

        app.MapPost("/requisicoes/{id:guid}/enviar", async (Guid id, HttpContext http, RequisitionCommands c) =>
            Results.Ok(await c.SendAsync(http.GetSession(), id))).RequireSupplySession().RequirePermissao((P.Requisicoes, Acao.Incluir), (P.Requisicoes, Acao.Alterar));

        // ---- Aprovações: aprovar, devolver para correção (reprovar) e recusar (encerra) ----
        // O corpo traz a etapa que a pessoa viu (stage): se já mudou, alguém decidiu antes.
        app.MapPost("/requisicoes/{id:guid}/aprovar", async (Guid id, DecisionRequest? input, HttpContext http, RequisitionCommands c) =>
            Results.Ok(await c.DecideApprovalAsync(http.GetSession(), id, RequisitionCommands.DecisionKind.Aprovar, expectedStage: input?.Stage))).RequireSupplySession().RequirePermissao((P.AprovacaoCompras, Acao.Aprovar));

        app.MapPost("/requisicoes/{id:guid}/reprovar", async (Guid id, ReasonRequest input, HttpContext http, RequisitionCommands c) =>
            Results.Ok(await c.DecideApprovalAsync(http.GetSession(), id, RequisitionCommands.DecisionKind.Devolver, input.Reason ?? "", input.Stage))).RequireSupplySession().RequirePermissao((P.AprovacaoCompras, Acao.Aprovar));

        app.MapPost("/requisicoes/{id:guid}/recusar", async (Guid id, ReasonRequest input, HttpContext http, RequisitionCommands c) =>
            Results.Ok(await c.DecideApprovalAsync(http.GetSession(), id, RequisitionCommands.DecisionKind.Recusar, input.Reason ?? "", input.Stage))).RequireSupplySession().RequirePermissao((P.AprovacaoCompras, Acao.Aprovar));

        // ---- Fila de compras ----
        app.MapPost("/requisicoes/{id:guid}/comprar", async (Guid id, PurchaseRequest input, HttpContext http, RequisitionCommands c) =>
            Results.Ok(await c.PurchaseAsync(http.GetSession(), id, input))).RequireSupplySession().RequirePermissao((P.PedidoCompra, Acao.Incluir));

        app.MapPost("/requisicoes/{id:guid}/devolver", async (Guid id, ReasonRequest input, HttpContext http, RequisitionCommands c) =>
            Results.Ok(await c.ReturnAsync(http.GetSession(), id, input.Reason))).RequireSupplySession().RequirePermissao((P.PedidoCompra, Acao.Alterar));

        app.MapPost("/requisicoes/{id:guid}/cancelar", async (Guid id, ReasonRequest input, HttpContext http, RequisitionCommands c) =>
            Results.Ok(await c.CancelAsync(http.GetSession(), id, input.Reason))).RequireSupplySession().RequirePermissao((P.PedidoCompra, Acao.Cancelar));

        app.MapPost("/requisicoes/{id:guid}/previsao", async (Guid id, ForecastRequest input, HttpContext http, RequisitionCommands c) =>
            Results.Ok(await c.ChangeForecastAsync(http.GetSession(), id, input))).RequireSupplySession().RequirePermissao((P.PedidoCompra, Acao.Alterar));

        app.MapPost("/requisicoes/{id:guid}/reabrir", async (Guid id, ReasonRequest input, HttpContext http, RequisitionCommands c) =>
            Results.Ok(await c.ReopenAsync(http.GetSession(), id, input.Reason))).RequireSupplySession().RequirePermissao((P.PedidoCompra, Acao.Alterar));

        // ---- Recebimento ----
        app.MapPost("/requisicoes/{id:guid}/receber", async (Guid id, ReceiptRequest input, HttpContext http, RequisitionCommands c) =>
            Results.Ok(await c.RegisterReceiptAsync(http.GetSession(), id, input))).RequireSupplySession().RequirePermissao((P.ConferenciaFisica, Acao.Incluir));

        app.MapPost("/requisicoes/{id:guid}/desfazer-recebimento", async (Guid id, ReasonRequest input, HttpContext http, RequisitionCommands c) =>
            Results.Ok(await c.UndoLastReceiptAsync(http.GetSession(), id, input.Reason))).RequireSupplySession().RequirePermissao((P.ConferenciaFisica, Acao.Cancelar));
    }
}
