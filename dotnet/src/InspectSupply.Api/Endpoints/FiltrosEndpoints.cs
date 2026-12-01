using System.Text.Json;
using Dapper;
using InspectSupply.Api.Infra;
using InspectSupply.Domain.Contracts;
using InspectSupply.Domain.Filtros;
using InspectSupply.Domain.Requisicoes;
using Npgsql;

namespace InspectSupply.Api.Endpoints;

// Filtros salvos da janela de filtros (tabela public.saved_filters, migração 0006).
// Ficam disponíveis para TODOS os usuários da empresa; só quem criou e os administradores
// alteram ou excluem. company_id e o autor vêm sempre da sessão.
public static class FiltrosEndpoints
{
    private sealed record Linha(Guid Id, string Name, string Conditions, Guid? CreatedBy, string? CriadoPor);

    private static bool PodeEditar(Session s, Guid? autor) => s.Role == Roles.Admin || autor == s.UserId;

    private static IReadOnlyList<Condicao> Ler(string json) =>
        JsonSerializer.Deserialize<List<Condicao>>(json, JsonSerializerOptions.Web) ?? [];

    private static string? Validar(SalvarFiltroRequest input)
    {
        if (!Filtros.TelaValida(input.Tela)) return "Tela inválida.";
        if (Filtros.ValidarNome(input.Nome) is { } erroNome) return erroNome;
        if (input.Condicoes is not { Count: > 0 }) return "Adicione pelo menos uma condição.";
        return Filtros.Validar(Filtros.Telas[input.Tela], input.Condicoes);
    }

    private const string Duplicado = "Já existe um filtro com esse nome nesta tela.";

    public static void MapFiltros(this WebApplication app)
    {
        app.MapGet("/filtros", async (string? tela, HttpContext http, NpgsqlDataSource db) =>
        {
            if (!Filtros.TelaValida(tela)) return Results.BadRequest(ActionResult.Fail("Tela inválida."));
            var s = http.GetSession();
            await using var conn = await db.OpenConnectionAsync();
            var linhas = await conn.QueryAsync<Linha>(
                """
                select f.id, f.name, f.conditions::text as conditions, f.created_by as CreatedBy,
                       coalesce(nullif(trim(u.display_name), ''), u.name) as CriadoPor
                from public.saved_filters f
                left join public.users u on u.id = f.created_by
                where f.company_id = @companyId and f.screen = @tela
                order by lower(f.name)
                """, new { companyId = s.CompanyId, tela });
            return Results.Ok(linhas.Select(l => new FiltroSalvoDto(l.Id, l.Name, Ler(l.Conditions), l.CriadoPor ?? "—", PodeEditar(s, l.CreatedBy))).ToList());
        }).RequireSupplySession();

        app.MapPost("/filtros", async (SalvarFiltroRequest input, HttpContext http, NpgsqlDataSource db) =>
        {
            if (Validar(input) is { } erro) return Results.Ok(ActionResult.Fail(erro));
            var s = http.GetSession();
            await using var conn = await db.OpenConnectionAsync();
            try
            {
                var id = await conn.ExecuteScalarAsync<Guid>(
                    """
                    insert into public.saved_filters (company_id, screen, name, conditions, created_by)
                    values (@companyId, @tela, @nome, @condicoes::jsonb, @userId)
                    returning id
                    """, new { companyId = s.CompanyId, tela = input.Tela, nome = input.Nome.Trim(), condicoes = JsonSerializer.Serialize(input.Condicoes, JsonSerializerOptions.Web), userId = s.UserId });
                return Results.Ok(ActionResult.Success(id, "Filtro salvo."));
            }
            catch (PostgresException ex) when (ex.SqlState == PostgresErrorCodes.UniqueViolation)
            {
                return Results.Ok(ActionResult.Fail(Duplicado));
            }
        }).RequireSupplySession();

        app.MapPut("/filtros/{id:guid}", async (Guid id, SalvarFiltroRequest input, HttpContext http, NpgsqlDataSource db) =>
        {
            if (Validar(input) is { } erro) return Results.Ok(ActionResult.Fail(erro));
            var s = http.GetSession();
            await using var conn = await db.OpenConnectionAsync();
            var atual = await conn.QuerySingleOrDefaultAsync<(Guid? Autor, string Tela)>(
                "select created_by, screen from public.saved_filters where id = @id and company_id = @companyId",
                new { id, companyId = s.CompanyId });
            if (atual == default || atual.Tela != input.Tela) return Results.Ok(ActionResult.Fail("Filtro não encontrado."));
            if (!PodeEditar(s, atual.Autor)) return Results.Ok(ActionResult.Fail("Só quem criou o filtro ou um administrador pode alterá-lo."));
            try
            {
                await conn.ExecuteAsync(
                    """
                    update public.saved_filters set name = @nome, conditions = @condicoes::jsonb, updated_at = now()
                    where id = @id and company_id = @companyId
                    """, new { id, companyId = s.CompanyId, nome = input.Nome.Trim(), condicoes = JsonSerializer.Serialize(input.Condicoes, JsonSerializerOptions.Web) });
                return Results.Ok(ActionResult.Success(id, "Filtro atualizado."));
            }
            catch (PostgresException ex) when (ex.SqlState == PostgresErrorCodes.UniqueViolation)
            {
                return Results.Ok(ActionResult.Fail(Duplicado));
            }
        }).RequireSupplySession();

        app.MapDelete("/filtros/{id:guid}", async (Guid id, HttpContext http, NpgsqlDataSource db) =>
        {
            var s = http.GetSession();
            await using var conn = await db.OpenConnectionAsync();
            if (!await ExisteAsync(conn, id, s.CompanyId)) return Results.Ok(ActionResult.Fail("Filtro não encontrado."));
            var autor = await conn.QuerySingleOrDefaultAsync<Guid?>("select created_by from public.saved_filters where id = @id and company_id = @companyId", new { id, companyId = s.CompanyId });
            if (!PodeEditar(s, autor)) return Results.Ok(ActionResult.Fail("Só quem criou o filtro ou um administrador pode excluí-lo."));
            await conn.ExecuteAsync("delete from public.saved_filters where id = @id and company_id = @companyId", new { id, companyId = s.CompanyId });
            return Results.Ok(ActionResult.Success(id, "Filtro excluído."));
        }).RequireSupplySession();
    }

    private static Task<bool> ExisteAsync(NpgsqlConnection conn, Guid id, Guid companyId) =>
        conn.ExecuteScalarAsync<bool>("select exists(select 1 from public.saved_filters where id = @id and company_id = @companyId)", new { id, companyId });
}
