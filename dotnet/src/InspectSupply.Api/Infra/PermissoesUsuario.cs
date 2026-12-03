using System.Data;
using Dapper;
using InspectSupply.Domain.Contracts;
using InspectSupply.Domain.Permissoes;
using Npgsql;

namespace InspectSupply.Api.Infra;

// Permissões por tela e ação de quem chama (grupo + exceções da tabela user_permissions).
// Carrega uma vez por requisição HTTP. Enquanto a migration 0008 não for aplicada, a
// tabela não existe e vale só o padrão do grupo.
public sealed class PermissoesUsuario(NpgsqlDataSource db)
{
    private IReadOnlySet<string>? _daSessao;

    public async Task<IReadOnlySet<string>> DaSessaoAsync(Session s)
    {
        if (_daSessao is not null) return _daSessao;
        await using var conn = await db.OpenConnectionAsync();
        return _daSessao = Permissoes.Efetivas(s.Role, await ExcecoesAsync(conn, s.CompanyId, s.UserId));
    }

    public static async Task<bool> TabelaExisteAsync(IDbConnection conn, IDbTransaction? tx = null) =>
        await conn.ExecuteScalarAsync<bool>("select to_regclass('public.user_permissions') is not null", transaction: tx);

    private sealed class Row { public string Screen { get; set; } = ""; public string Action { get; set; } = ""; public bool Allowed { get; set; } }

    // Fora de transação (sem a tabela, a consulta falharia e abortaria a transação).
    public static async Task<IReadOnlyList<PermissaoExcecao>> ExcecoesAsync(IDbConnection conn, Guid companyId, Guid userId)
    {
        if (!await TabelaExisteAsync(conn)) return [];
        var rows = await conn.QueryAsync<Row>(
            "select screen, action, allowed from public.user_permissions where user_id = @userId and company_id = @companyId",
            new { userId, companyId });
        return rows.Select(r => new PermissaoExcecao(r.Screen, r.Action, r.Allowed)).ToList();
    }
}

public static class PermissaoEndpointExtensions
{
    // A rota exige ao menos uma das (tela, ação). Sem ela: leitura volta 403; ação volta a
    // mensagem em português, no mesmo formato das outras recusas.
    public static TBuilder RequirePermissao<TBuilder>(this TBuilder builder, params (string Tela, string Acao)[] qualquerUma)
        where TBuilder : IEndpointConventionBuilder
    {
        builder.AddEndpointFilter(async (ctx, next) =>
        {
            var http = ctx.HttpContext;
            var s = http.GetSession();
            var minhas = await http.RequestServices.GetRequiredService<PermissoesUsuario>().DaSessaoAsync(s);
            if (qualquerUma.Any(p => minhas.Contains(Permissoes.Chave(p.Tela, p.Acao)))) return await next(ctx);
            if (HttpMethods.IsGet(http.Request.Method)) return Results.StatusCode(StatusCodes.Status403Forbidden);
            var (tela, acao) = qualquerUma[0];
            var nome = Permissoes.Tela(tela)?.Nome ?? tela;
            return Results.Ok(ActionResult.Fail($"Você não tem permissão para {Acao.Rotulo(acao).ToLowerInvariant()} em {nome}. Fale com o administrador."));
        });
        return builder;
    }
}
