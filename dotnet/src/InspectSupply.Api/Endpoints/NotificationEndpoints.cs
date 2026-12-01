using Dapper;
using InspectSupply.Api.Infra;
using InspectSupply.Domain.Contracts;
using Npgsql;

namespace InspectSupply.Api.Endpoints;

// Avisos do sino: os da pessoa e os da empresa toda (user_id nulo), menos os dispensados.
public static class NotificationEndpoints
{
    private sealed class Row
    {
        public Guid Id { get; set; } public string Type { get; set; } = ""; public string Title { get; set; } = ""; public string Message { get; set; } = "";
        public string? Link { get; set; } public DateTime CreatedAt { get; set; } public bool Read { get; set; }
    }

    public static void MapNotifications(this WebApplication app)
    {
        app.MapGet("/notificacoes", async (HttpContext http, NpgsqlDataSource db) =>
        {
            var s = http.GetSession();
            await using var conn = await db.OpenConnectionAsync();
            var rows = await conn.QueryAsync<Row>(
                """
                select n.id, n.type, n.title, n.message, n.link, n.created_at, (nr.read_at is not null) as read
                from public.notifications n
                left join public.notification_receipts nr on nr.notification_id = n.id and nr.user_id = @userId
                where n.company_id = @companyId and (n.user_id = @userId or n.user_id is null) and nr.dismissed_at is null
                order by n.created_at desc
                limit 50
                """, new { userId = s.UserId, companyId = s.CompanyId });
            return Results.Ok(rows.Select(r => new NotificationRow(r.Id, r.Type, r.Title, r.Message, r.Link, new DateTimeOffset(DateTime.SpecifyKind(r.CreatedAt, DateTimeKind.Utc)), r.Read)));
        }).RequireSupplySession();

        app.MapPost("/notificacoes/{id:guid}/lida", async (Guid id, HttpContext http, NpgsqlDataSource db) =>
        {
            var s = http.GetSession();
            await using var conn = await db.OpenConnectionAsync();
            // Só marca aviso visível para a pessoa, na conta dela.
            await conn.ExecuteAsync(
                """
                insert into public.notification_receipts (notification_id, user_id, read_at)
                select n.id, @userId, now() from public.notifications n
                where n.id = @id and n.company_id = @companyId and (n.user_id = @userId or n.user_id is null)
                on conflict (notification_id, user_id) do update set read_at = coalesce(public.notification_receipts.read_at, now())
                """, new { id, userId = s.UserId, companyId = s.CompanyId });
            return Results.NoContent();
        }).RequireSupplySession();
    }
}
