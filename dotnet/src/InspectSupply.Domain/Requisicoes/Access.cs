namespace InspectSupply.Domain.Requisicoes;

// Quem cria e quem vê cada requisição (especificação, seções 3 e 6). Pura.
// O servidor carrega as permissões da pessoa e chama estas funções; a consulta
// da lista usa os mesmos escopos.

// IsDirector = Diretoria da empresa (decisão de 04/12/2026): aprova a segunda etapa das
// requisições da empresa em todos os setores. Gestor continua sendo por setor.
public sealed record UnitMembership(Guid BusinessUnitId, bool CanRequest, bool CanBuy, bool CanReceive, bool IsDirector = false);
public sealed record DepartmentMembership(Guid DepartmentId, bool CanCreate, bool CanViewSector, bool IsManager);
public sealed record Membership(IReadOnlyList<UnitMembership> Units, IReadOnlyList<DepartmentMembership> Departments)
{
    public bool CanBuyIn(Guid businessUnitId) => Units.Any(u => u.BusinessUnitId == businessUnitId && u.CanBuy);
    public bool CanReceiveIn(Guid businessUnitId) => Units.Any(u => u.BusinessUnitId == businessUnitId && u.CanReceive);
    public bool IsDirectorIn(Guid businessUnitId) => Units.Any(u => u.BusinessUnitId == businessUnitId && u.IsDirector);
    public DepartmentMembership? In(Guid departmentId) => Departments.FirstOrDefault(d => d.DepartmentId == departmentId);
}

public sealed record UnitOption(Guid Id, string Name, string Prefix, bool Active);
public sealed record DepartmentOption(Guid Id, string Name, bool Active, IReadOnlyList<Guid> BusinessUnitIds);

// Onde a pessoa pode abrir requisição: empresa em que pode pedir × setor em
// que pode criar e que existe naquela empresa. Só cadastros ativos.
public sealed record RequestOption(UnitOption Unit, IReadOnlyList<DepartmentOption> Departments);

// Escopos de visão: as próprias sempre; o setor (ver o setor ou gestor), a empresa
// inteira para a Diretoria e para Compras (comprar), Recebimento a partir da compra
// aprovada; nunca o rascunho alheio. O administrador vê tudo.
// Comprador vê a empresa inteira em qualquer etapa (pedido de 08/12/2026): acompanha as
// aprovações e as recusas, sem aprovar.
public sealed record Scopes(Guid UserId, bool Admin, IReadOnlyList<Guid> DepartmentIds, IReadOnlyList<Guid> PurchasingUnitIds,
    IReadOnlyList<Guid>? DirectorUnitIds = null, IReadOnlyList<Guid>? BuyerUnitIds = null)
{
    public IReadOnlyList<Guid> DirectorUnits => DirectorUnitIds ?? [];
    public IReadOnlyList<Guid> BuyerUnits => BuyerUnitIds ?? [];
}

public static class Access
{
    // Compras e Recebimento enxergam a requisição a partir daqui.
    public static readonly IReadOnlyList<string> PurchasingStatuses =
        [Status.AguardandoCompra, Status.Comprada, Status.RecebidaParcial, Status.Concluida, Status.Cancelada];

    // Administrador vale tudo (decisões de 02 e 03/12/2026): pedir, comprar e receber em todas as
    // empresas; criar, ver o setor e gestor em todos os setores; aprova também o próprio pedido
    // (AwaitsMyApproval) e vê, edita, envia e exclui as requisições dos outros, inclusive rascunhos
    // (CanView, Lifecycle.CanEdit/CanDelete).
    // Exceção (decisão de 08/12/2026): a Diretoria não vem do papel. O administrador só é Diretoria
    // nas empresas em que estiver marcado (business_unit_members.is_director), como qualquer pessoa.
    public static Membership ForAdmin(IEnumerable<Guid> businessUnitIds, IEnumerable<Guid> departmentIds, IEnumerable<Guid>? directorUnitIds = null)
    {
        var directors = (directorUnitIds ?? []).ToHashSet();
        return new(
            businessUnitIds.Distinct().Select(id => new UnitMembership(id, CanRequest: true, CanBuy: true, CanReceive: true, IsDirector: directors.Contains(id))).ToList(),
            departmentIds.Distinct().Select(id => new DepartmentMembership(id, CanCreate: true, CanViewSector: true, IsManager: true)).ToList());
    }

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
        member.Departments.Where(d => d.CanViewSector || d.IsManager).Select(d => d.DepartmentId).ToList(),
        member.Units.Where(u => u.CanBuy || u.CanReceive).Select(u => u.BusinessUnitId).ToList(),
        member.Units.Where(u => u.IsDirector).Select(u => u.BusinessUnitId).ToList(),
        member.Units.Where(u => u.CanBuy).Select(u => u.BusinessUnitId).ToList());

    // Fila de Aprovações: setores em que a pessoa é gestor e empresas em que é Diretoria.
    public static (IReadOnlyList<Guid> GestorDepartments, IReadOnlyList<Guid> DiretoriaUnits) ApprovalScopes(Membership member) => (
        member.Departments.Where(d => d.IsManager).Select(d => d.DepartmentId).ToList(),
        member.Units.Where(u => u.IsDirector).Select(u => u.BusinessUnitId).ToList());

    public static bool IsApprover(Membership member)
    {
        var (gestor, diretoria) = ApprovalScopes(member);
        return gestor.Count > 0 || diretoria.Count > 0;
    }

    // A requisição aguarda a decisão desta pessoa agora? Gestor: no setor; Diretoria: na
    // empresa, e nunca quem já aprovou a etapa do gestor nesta rodada (sempre duas pessoas,
    // decisão de 04/12/2026, vale também para o administrador). Ninguém decide o próprio
    // pedido, exceto o administrador.
    public static bool AwaitsMyApproval(string status, string? stage, Guid requesterId, Guid departmentId, Guid businessUnitId, Guid userId, Membership member,
        bool admin = false, Guid? managerApproverId = null)
    {
        if (status != Status.EmAprovacao || stage is null || (requesterId == userId && !admin)) return false;
        if (stage == Stage.Gestor) return member.Departments.Any(d => d.DepartmentId == departmentId && d.IsManager);
        return member.IsDirectorIn(businessUnitId) && managerApproverId != userId;
    }

    public static bool CanView(Guid requesterId, string status, Guid departmentId, Guid businessUnitId, Scopes scopes)
    {
        if (requesterId == scopes.UserId || scopes.Admin) return true;
        if (status == Status.Rascunho) return false;
        if (scopes.DepartmentIds.Contains(departmentId)) return true;
        if (scopes.DirectorUnits.Contains(businessUnitId) || scopes.BuyerUnits.Contains(businessUnitId)) return true;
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
