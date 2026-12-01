using System.Data;
using Dapper;
using InspectSupply.Domain.Requisicoes;

namespace InspectSupply.Api.Requisicoes;

// Avisos no sino das Requisições. Roda dentro da transação da mudança de
// status: aviso e histórico entram juntos. Só pessoas ativas; quem fez a ação
// não recebe aviso.
public sealed record RequisitionChange(
    Guid CompanyId, Guid RequisitionId, string? Number, Guid BusinessUnitId, Guid DepartmentId,
    Guid RequesterId, Guid ActorId, string? From, string To, string? Stage);

public static class RequisitionNotifier
{
    private static async Task<IEnumerable<Guid>> PeopleForAsync(IDbConnection conn, IDbTransaction tx, RequisitionChange c, Audience audience)
    {
        switch (audience)
        {
            case Audience.Requester:
                return [c.RequesterId];
            case Audience.Managers or Audience.Directors:
            {
                var column = audience == Audience.Managers ? "is_manager" : "is_director";
                return await conn.QueryAsync<Guid>(
                    $"""
                    select m.user_id from public.department_members m join public.users u on u.id = m.user_id
                    where m.company_id = @CompanyId and m.department_id = @DepartmentId and u.active and m.{column}
                    """, c, tx);
            }
            default:
            {
                var column = audience == Audience.Buyers ? "can_buy" : "can_receive";
                return await conn.QueryAsync<Guid>(
                    $"""
                    select m.user_id from public.business_unit_members m join public.users u on u.id = m.user_id
                    where m.company_id = @CompanyId and m.business_unit_id = @BusinessUnitId and u.active and m.{column}
                    """, c, tx);
            }
        }
    }

    public static async Task NotifyAsync(IDbConnection conn, IDbTransaction tx, RequisitionChange change)
    {
        var (title, message) = Notify.Text(change.Number, change.To, change.Stage, change.From == change.To);
        var links = new Dictionary<Guid, string>();
        foreach (var audience in Notify.Audiences(change.To, change.Stage, change.From))
            foreach (var userId in await PeopleForAsync(conn, tx, change, audience))
                if (userId != change.ActorId) links.TryAdd(userId, $"{Notify.PathFor(audience)}?editar={change.RequisitionId}");

        foreach (var (userId, link) in links)
        {
            await conn.ExecuteAsync(
                "insert into public.notifications (company_id, user_id, type, title, message, link) values (@companyId, @userId, @type, @title, @message, @link)",
                new { companyId = change.CompanyId, userId, type = Notify.Type, title, message, link }, tx);
        }
    }
}
