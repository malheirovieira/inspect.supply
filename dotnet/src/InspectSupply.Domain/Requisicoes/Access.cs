namespace InspectSupply.Domain.Requisicoes;

// Quem cria e quem vê cada requisição (especificação, seções 3 e 6). Pura.
// O servidor carrega as permissões da pessoa e chama estas funções; a consulta
// da lista usa os mesmos escopos.

public sealed record UnitMembership(Guid BusinessUnitId, bool CanRequest, bool CanBuy, bool CanReceive);
public sealed record DepartmentMembership(Guid DepartmentId, bool CanCreate, bool CanViewSector, bool IsManager, bool IsDirector);
public sealed record Membership(IReadOnlyList<UnitMembership> Units, IReadOnlyList<DepartmentMembership> Departments)
{
    public bool CanBuyIn(Guid businessUnitId) => Units.Any(u => u.BusinessUnitId == businessUnitId && u.CanBuy);
    public bool CanReceiveIn(Guid businessUnitId) => Units.Any(u => u.BusinessUnitId == businessUnitId && u.CanReceive);
    public DepartmentMembership? In(Guid departmentId) => Departments.FirstOrDefault(d => d.DepartmentId == departmentId);
}

public sealed record UnitOption(Guid Id, string Name, string Prefix, bool Active);
public sealed record DepartmentOption(Guid Id, string Name, bool Active, IReadOnlyList<Guid> BusinessUnitIds);

// Onde a pessoa pode abrir requisição: empresa em que pode pedir × setor em
// que pode criar e que existe naquela empresa. Só cadastros ativos.
public sealed record RequestOption(UnitOption Unit, IReadOnlyList<DepartmentOption> Departments);

// Escopos de visão: as próprias sempre; o setor (ver o setor, gestor ou
// diretor) e Compras/Recebimento da empresa, nunca o rascunho alheio.
public sealed record Scopes(Guid UserId, bool Admin, IReadOnlyList<Guid> DepartmentIds, IReadOnlyList<Guid> PurchasingUnitIds);

public static class Access
{
    // Compras e Recebimento enxergam a requisição a partir daqui.
    public static readonly IReadOnlyList<string> PurchasingStatuses =
        [Status.AguardandoCompra, Status.Comprada, Status.RecebidaParcial, Status.Concluida, Status.Cancelada];

    // Administrador vale tudo (decisão de 02/12/2026): pedir, comprar e receber em todas as
    // empresas; criar, ver o setor, gestor e diretor em todos os setores. Continua sem aprovar
    // o próprio pedido (AwaitsMyApproval) e sem ver o rascunho alheio (CanView).
    public static Membership ForAdmin(IEnumerable<Guid> businessUnitIds, IEnumerable<Guid> departmentIds) => new(
        businessUnitIds.Distinct().Select(id => new UnitMembership(id, CanRequest: true, CanBuy: true, CanReceive: true)).ToList(),
        departmentIds.Distinct().Select(id => new DepartmentMembership(id, CanCreate: true, CanViewSector: true, IsManager: true, IsDirector: true)).ToList());

    public static IReadOnlyList<RequestOption> RequestOptions(Membership member, IEnumerable<UnitOption> units, IReadOnlyList<DepartmentOption> departments)
    {
        var requestable = member.Units.Where(u => u.CanRequest).Select(u => u.BusinessUnitId).ToHashSet();
        var creatable = member.Departments.Where(d => d.CanCreate).Select(d => d.DepartmentId).ToHashSet();
        return units
            .Where(unit => unit.Active && requestable.Contains(unit.Id))
            .Select(unit => new RequestOption(unit, departments.Where(d => d.Active && creatable.Contains(d.Id) && d.BusinessUnitIds.Contains(unit.Id)).ToList()))
            .Where(option => option.Departments.Count > 0)
            .ToList();
    }

    public static bool CanRequestIn(Membership member, Guid businessUnitId, Guid departmentId, IEnumerable<Guid> departmentUnitIds) =>
        member.Units.Any(u => u.BusinessUnitId == businessUnitId && u.CanRequest) &&
        member.Departments.Any(d => d.DepartmentId == departmentId && d.CanCreate) &&
        departmentUnitIds.Contains(businessUnitId);

    public static Scopes ViewScopes(Guid userId, string role, Membership member) => new(
        userId,
        role == Roles.Admin,
        member.Departments.Where(d => d.CanViewSector || d.IsManager || d.IsDirector).Select(d => d.DepartmentId).ToList(),
        member.Units.Where(u => u.CanBuy || u.CanReceive).Select(u => u.BusinessUnitId).ToList());

    // Fila de Aprovações: setores em que a pessoa aprova como gestor e como diretor.
    public static (IReadOnlyList<Guid> Gestor, IReadOnlyList<Guid> Diretor) ApprovalDepartments(Membership member) => (
        member.Departments.Where(d => d.IsManager).Select(d => d.DepartmentId).ToList(),
        member.Departments.Where(d => d.IsDirector).Select(d => d.DepartmentId).ToList());

    public static bool AwaitsMyApproval(string status, string? stage, Guid requesterId, Guid departmentId, Guid userId, Membership member)
    {
        if (status != Status.EmAprovacao || stage is null || requesterId == userId) return false;
        var (gestor, diretor) = ApprovalDepartments(member);
        return (stage == Stage.Gestor ? gestor : diretor).Contains(departmentId);
    }

    public static bool CanView(Guid requesterId, string status, Guid departmentId, Guid businessUnitId, Scopes scopes)
    {
        if (requesterId == scopes.UserId) return true;
        if (status == Status.Rascunho) return false;
        if (scopes.Admin) return true;
        if (scopes.DepartmentIds.Contains(departmentId)) return true;
        return scopes.PurchasingUnitIds.Contains(businessUnitId) && PurchasingStatuses.Contains(status);
    }
}

// Papéis do Supply. Quem aprova cada requisição vem das alçadas, não de um papel próprio.
public static class Roles
{
    public const string Admin = "ADMIN";
    public const string Buyer = "BUYER";
    public const string Requester = "REQUESTER";

    public static readonly IReadOnlyDictionary<string, string> Labels = new Dictionary<string, string>
    {
        [Admin] = "Administrador",
        [Buyer] = "Comprador",
        [Requester] = "Requisitante",
    };
}
