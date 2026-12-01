using System.Security.Claims;
using Dapper;
using Npgsql;

namespace InspectSupply.Api.Infra;

// Única fonte de {UserId, CompanyId, Role} usada pela API. Vem do token
// validado + cadastro no banco; nunca de corpo, query string ou cabeçalho.
public sealed record Session(
    Guid UserId, Guid CompanyId, string CompanyName, string Role, string Name, string DisplayName,
    string Email, string? AvatarUrl, bool MustChangePassword, string AccessToken);

public static class SessionExtensions
{
    private const string Key = "supply.session";

    public static Session GetSession(this HttpContext context) =>
        context.Items[Key] as Session ?? throw new InvalidOperationException("Endpoint sem o filtro de sessão.");

    internal static void SetSession(this HttpContext context, Session session) => context.Items[Key] = session;

    // Todo endpoint de negócio passa por aqui (requireSession da versão web).
    public static TBuilder RequireSupplySession<TBuilder>(this TBuilder builder) where TBuilder : IEndpointConventionBuilder
    {
        builder.RequireAuthorization();
        builder.AddEndpointFilter<TBuilder, SessionFilter>();
        return builder;
    }
}

public sealed class SessionFilter(NpgsqlDataSource db) : IEndpointFilter
{
    private sealed record UserRow(
        Guid Id, Guid CompanyId, string CompanyName, bool CompanyActive, string Name, string? DisplayName, string Email,
        string Role, string? AvatarUrl, bool Active, bool MustChangePassword, DateTime? LastAccessAt);

    public async ValueTask<object?> InvokeAsync(EndpointFilterInvocationContext context, EndpointFilterDelegate next)
    {
        var http = context.HttpContext;
        var sub = http.User.FindFirstValue(ClaimTypes.NameIdentifier) ?? http.User.FindFirstValue("sub");
        if (!Guid.TryParse(sub, out var userId)) return Results.Unauthorized();

        await using var conn = await db.OpenConnectionAsync(http.RequestAborted);
        var user = await conn.QuerySingleOrDefaultAsync<UserRow>(
            """
            select u.id, u.company_id as CompanyId, c.name as CompanyName, c.active as CompanyActive, u.name, u.display_name as DisplayName,
                   u.email, u.role, u.avatar_url as AvatarUrl, u.active, u.must_change_password as MustChangePassword, u.last_access_at as LastAccessAt
            from public.users u join public.companies c on c.id = u.company_id
            where u.id = @userId
            """, new { userId });

        // Usuário desativado ou empresa inativa: sem acesso (os dados ficam).
        if (user is null || !user.Active || !user.CompanyActive) return Results.Unauthorized();

        // Último acesso: no máximo uma gravação a cada 15 minutos por pessoa.
        if (user.LastAccessAt is null || DateTime.UtcNow - user.LastAccessAt.Value.ToUniversalTime() > TimeSpan.FromMinutes(15))
        {
            try { await conn.ExecuteAsync("update public.users set last_access_at = now() where id = @userId", new { userId }); }
            catch (NpgsqlException) { }
        }

        var token = http.Request.Headers.Authorization.ToString();
        http.SetSession(new Session(
            user.Id, user.CompanyId, user.CompanyName, user.Role, user.Name,
            string.IsNullOrWhiteSpace(user.DisplayName) ? user.Name : user.DisplayName.Trim(),
            user.Email, user.AvatarUrl, user.MustChangePassword,
            token.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase) ? token[7..] : ""));
        return await next(context);
    }
}
