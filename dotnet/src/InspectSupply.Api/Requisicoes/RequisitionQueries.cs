using InspectSupply.Domain.Filtros;
using System.Data;
using Dapper;
using InspectSupply.Api.Infra;
using InspectSupply.Domain.Common;
using InspectSupply.Domain.Contracts;
using InspectSupply.Domain.Permissoes;
using InspectSupply.Domain.Requisicoes;
using P = InspectSupply.Domain.Permissoes.Permissoes;
using Npgsql;

namespace InspectSupply.Api.Requisicoes;

// Consultas das Requisições. Sempre pela conta da sessão; a visão segue
// Domain/Requisicoes/Access.cs (CanView), aqui em forma de SQL.
public sealed class RequisitionQueries(NpgsqlDataSource db, SupabaseStorage storage)
{
    private const int PhotoLinkSeconds = 60 * 60;

    // ---- Linhas do banco (Dapper, snake_case → PascalCase) ----
    private sealed class UnitMemberRow { public Guid BusinessUnitId { get; set; } public bool CanRequest { get; set; } public bool CanBuy { get; set; } public bool CanReceive { get; set; } public bool IsDirector { get; set; } }
    private sealed class DeptMemberRow { public Guid DepartmentId { get; set; } public bool CanCreate { get; set; } public bool CanViewSector { get; set; } public bool IsManager { get; set; } }
    private sealed class UnitRow { public Guid Id { get; set; } public string Name { get; set; } = ""; public string Prefix { get; set; } = ""; public bool Active { get; set; } }
    private sealed class DeptRow { public Guid Id { get; set; } public string Name { get; set; } = ""; public bool Active { get; set; } public Guid[] BusinessUnitIds { get; set; } = []; }

    private sealed class ListRow
    {
        public Guid Id { get; set; } public string? Number { get; set; } public string Status { get; set; } = ""; public string? Stage { get; set; }
        public Guid RequesterId { get; set; } public long EstimatedTotalCents { get; set; } public DateTime CreatedAt { get; set; } public DateTime? SubmittedAt { get; set; }
        public string? ForecastDate { get; set; } public string UnitName { get; set; } = ""; public string UnitPrefix { get; set; } = ""; public string DepartmentName { get; set; } = "";
        public string RequesterName { get; set; } = ""; public long ItemCount { get; set; }
        public string? PurchaseDate { get; set; } public string? ArrivalDate { get; set; }
        public string? DecisionBy { get; set; } public DateTime? DecisionAt { get; set; } public string? DecisionReason { get; set; } public string? DecisionMessage { get; set; }
    }

    private sealed class HeaderRow
    {
        public Guid Id { get; set; } public string? Number { get; set; } public string Status { get; set; } = ""; public string? Stage { get; set; }
        public Guid RequesterId { get; set; } public Guid BusinessUnitId { get; set; } public Guid DepartmentId { get; set; } public string Notes { get; set; } = "";
        public long EstimatedTotalCents { get; set; } public long? ApprovedTotalCents { get; set; } public long? PurchaseTotalCents { get; set; }
        public DateTime CreatedAt { get; set; } public DateTime? SubmittedAt { get; set; }
        public string? PurchaseDate { get; set; } public string? ForecastDate { get; set; } public string? ArrivalDate { get; set; }
        public string UnitName { get; set; } = ""; public string UnitPrefix { get; set; } = ""; public string DepartmentName { get; set; } = ""; public string RequesterName { get; set; } = "";
    }

    private sealed class ItemRow
    {
        public Guid Id { get; set; } public Guid ProductId { get; set; } public string ProductCode { get; set; } = ""; public string ProductDescription { get; set; } = "";
        public string Unit { get; set; } = ""; public long QuantityMilli { get; set; } public long ReceivedMilli { get; set; } public long UnitPriceCents { get; set; }
        public long? PurchaseUnitPriceCents { get; set; } public string NeedDate { get; set; } = ""; public string? Equipment { get; set; } public string BrandModel { get; set; } = "";
        public string UseLocation { get; set; } = ""; public string UseDescription { get; set; } = ""; public string? PhotoPath { get; set; }
    }

    private sealed class EventRow { public long Id { get; set; } public Guid? ActorId { get; set; } public string? ActorName { get; set; } public string? FromStatus { get; set; } public string ToStatus { get; set; } = ""; public string Message { get; set; } = ""; public DateTime CreatedAt { get; set; } public string? Stage { get; set; } public string? Reason { get; set; } }
    private sealed class ReceiptRow { public Guid Id { get; set; } public string Kind { get; set; } = ""; public Guid? ReversesId { get; set; } public DateTime CreatedAt { get; set; } }
    private sealed class ProductRow { public Guid Id { get; set; } public string Code { get; set; } = ""; public string Description { get; set; } = ""; public string Unit { get; set; } = ""; public long? ReferencePriceCents { get; set; } }

    internal static DateTimeOffset Utc(DateTime value) => new(DateTime.SpecifyKind(value, DateTimeKind.Utc));

    // ---- Permissões da pessoa ----

    // Administrador vale tudo (decisão de 02/12/2026): tem todas as permissões em todas as
    // empresas e setores da conta, inclusive os criados depois (Access.ForAdmin). O papel vem da sessão.
    public async Task<Membership> LoadMembershipAsync(IDbConnection conn, Guid companyId, Guid userId, string role, IDbTransaction? tx = null)
    {
        if (role == Roles.Admin)
        {
            var allUnits = await conn.QueryAsync<Guid>("select id from public.business_units where company_id = @companyId", new { companyId }, tx);
            var allDepartments = await conn.QueryAsync<Guid>("select id from public.departments where company_id = @companyId", new { companyId }, tx);
            // Diretoria só onde está marcado (decisão de 08/12/2026), mesmo para o administrador.
            var directorUnits = await conn.QueryAsync<Guid>(
                "select business_unit_id from public.business_unit_members where company_id = @companyId and user_id = @userId and is_director",
                new { companyId, userId }, tx);
            return Access.ForAdmin(allUnits, allDepartments, directorUnits);
        }
        var units = await conn.QueryAsync<UnitMemberRow>(
            "select business_unit_id, can_request, can_buy, can_receive, is_director from public.business_unit_members where company_id = @companyId and user_id = @userId",
            new { companyId, userId }, tx);
        var departments = await conn.QueryAsync<DeptMemberRow>(
            "select department_id, can_create, can_view_sector, is_manager from public.department_members where company_id = @companyId and user_id = @userId",
            new { companyId, userId }, tx);
        return new Membership(
            units.Select(u => new UnitMembership(u.BusinessUnitId, u.CanRequest, u.CanBuy, u.CanReceive, u.IsDirector)).ToList(),
            departments.Select(d => new DepartmentMembership(d.DepartmentId, d.CanCreate, d.CanViewSector, d.IsManager)).ToList());
    }

    public async Task<Membership> LoadMembershipAsync(Guid companyId, Guid userId, string role)
    {
        await using var conn = await db.OpenConnectionAsync();
        return await LoadMembershipAsync(conn, companyId, userId, role);
    }

    public async Task<IReadOnlyList<RequestOptionDto>> RequestOptionsAsync(Guid companyId, Membership member)
    {
        await using var conn = await db.OpenConnectionAsync();
        var units = await conn.QueryAsync<UnitRow>("select id, name, prefix, active from public.business_units where company_id = @companyId order by name", new { companyId });
        var departments = await conn.QueryAsync<DeptRow>(
            """
            select d.id, d.name, d.active,
                   coalesce(array_agg(dbu.business_unit_id) filter (where dbu.business_unit_id is not null), '{}') as business_unit_ids
            from public.departments d left join public.department_business_units dbu on dbu.department_id = d.id and dbu.company_id = d.company_id
            where d.company_id = @companyId group by d.id order by d.name
            """, new { companyId });
        var options = Access.RequestOptions(
            member,
            units.Select(u => new UnitOption(u.Id, u.Name, u.Prefix, u.Active)),
            departments.Select(d => new DepartmentOption(d.Id, d.Name, d.Active, d.BusinessUnitIds)).ToList());
        return options.Select(o => new RequestOptionDto(o.Unit.Id, o.Unit.Name, o.Unit.Prefix, o.Departments.Select(d => new DepartmentChoice(d.Id, d.Name)).ToList())).ToList();
    }

    // ---- Filtros de visão (a mesma regra de Access.CanView) ----

    // Devolve o trecho SQL e preenche os parâmetros. Alias da requisição: r.
    private static string VisibleWhere(Scopes scopes, DynamicParameters p)
    {
        p.Add("viewerId", scopes.UserId);
        // Administrador vê tudo, inclusive os rascunhos dos outros (decisão de 03/12/2026).
        if (scopes.Admin) return "true";
        p.Add("scopeDepartments", scopes.DepartmentIds.ToArray());
        p.Add("scopeUnits", scopes.PurchasingUnitIds.ToArray());
        p.Add("purchasingStatuses", Access.PurchasingStatuses.ToArray());
        p.Add("scopeDirectorUnits", scopes.DirectorUnits.ToArray());
        p.Add("scopeBuyerUnits", scopes.BuyerUnits.ToArray());
        return """
            (r.requester_id = @viewerId or (r.status <> 'RASCUNHO' and (
                r.department_id = any(@scopeDepartments)
                or r.business_unit_id = any(@scopeDirectorUnits)
                or r.business_unit_id = any(@scopeBuyerUnits)
                or (r.business_unit_id = any(@scopeUnits) and r.status = any(@purchasingStatuses)))))
            """;
    }

    // Pending, Rejected e Deliveries (pedido de 08/12/2026): Pedidos pendentes, Pedidos recusados e
    // Acompanhamento de entregas, sempre dentro do que a pessoa pode ver (VisibleWhere).
    public enum ListKind { Visible, Approvals, PurchaseQueue, ReceiptQueue, Pending, Rejected, Deliveries }

    public static readonly IReadOnlyList<string> DeliveryStatuses = [Domain.Requisicoes.Status.Comprada, Domain.Requisicoes.Status.RecebidaParcial, Domain.Requisicoes.Status.Concluida];

    // Quem aprovou a etapa do gestor na rodada atual (a mesma regra de Lifecycle.ManagerApprover):
    // o último evento Em aprovação → Em aprovação depois da última entrada em Em aprovação.
    internal const string ManagerApproverSql = """
        (select e.actor_id from public.requisition_events e
         where e.requisition_id = r.id and e.from_status = 'EM_APROVACAO' and e.to_status = 'EM_APROVACAO'
           and e.id > coalesce((select max(x.id) from public.requisition_events x
                                where x.requisition_id = r.id and x.to_status = 'EM_APROVACAO' and x.from_status is distinct from 'EM_APROVACAO'), 0)
         order by e.id desc limit 1)
        """;

    // Filtro: condições da janela de filtros (já validadas por Filtros.Validar no endpoint).
    // Empresa: a selecionada no topo; com ela, a lista mostra só essa empresa do grupo.
    public sealed record ListQuery(ListKind Kind, string? Q = null, string? Status = null, int Take = 200, IReadOnlyList<Condicao>? Filtro = null, Guid? Empresa = null);

    public async Task<IReadOnlyList<RequisitionRow>> ListAsync(Guid companyId, Scopes scopes, Membership member, ListQuery query)
    {
        var p = new DynamicParameters();
        p.Add("companyId", companyId);
        p.Add("take", Math.Clamp(query.Take, 1, 500));
        var where = new List<string> { "r.company_id = @companyId" };
        if (query.Empresa is { } empresa) { where.Add("r.business_unit_id = @empresa"); p.Add("empresa", empresa); }

        switch (query.Kind)
        {
            case ListKind.Visible:
                where.Add(VisibleWhere(scopes, p));
                if (Domain.Requisicoes.Status.IsValid(query.Status)) { where.Add("r.status = @status"); p.Add("status", query.Status); }
                break;

            case ListKind.Pending:
                where.Add(VisibleWhere(scopes, p));
                where.Add("r.status = 'EM_APROVACAO'");
                break;

            case ListKind.Rejected:
                where.Add(VisibleWhere(scopes, p));
                where.Add("r.status = 'RECUSADA'");
                break;

            case ListKind.Deliveries:
            {
                where.Add(VisibleWhere(scopes, p));
                var statuses = query.Status is not null && DeliveryStatuses.Contains(query.Status) ? [query.Status] : DeliveryStatuses.ToArray();
                where.Add("r.status = any(@deliveryStatuses)");
                p.Add("deliveryStatuses", statuses);
                break;
            }

            // Em aprovação na etapa em que a pessoa aprova (gestor no setor, Diretoria na empresa),
            // menos os próprios pedidos e, na Diretoria, as que ela mesma aprovou como gestor.
            case ListKind.Approvals:
            {
                var (gestor, diretoria) = Access.ApprovalScopes(member);
                if (gestor.Count == 0 && diretoria.Count == 0) return [];
                where.Add($"""
                    r.status = 'EM_APROVACAO' and (r.requester_id <> @viewerId or @viewerAdmin)
                    and ((r.stage = 'GESTOR' and r.department_id = any(@gestor))
                      or (r.stage = 'DIRETOR' and r.business_unit_id = any(@diretoria) and {ManagerApproverSql} is distinct from @viewerId))
                    """);
                p.Add("viewerId", scopes.UserId); p.Add("viewerAdmin", scopes.Admin); p.Add("gestor", gestor.ToArray()); p.Add("diretoria", diretoria.ToArray());
                break;
            }

            // Filas de Compras e de Recebimento: as empresas em que a pessoa compra (ou recebe), nos status da fila.
            case ListKind.PurchaseQueue or ListKind.ReceiptQueue:
            {
                var purchase = query.Kind == ListKind.PurchaseQueue;
                var unitIds = member.Units.Where(u => purchase ? u.CanBuy : u.CanReceive).Select(u => u.BusinessUnitId).ToArray();
                if (unitIds.Length == 0) return [];
                var allowed = purchase ? Purchase.QueueStatuses : Receipt.QueueStatuses;
                var statuses = query.Status is not null && allowed.Contains(query.Status) ? [query.Status] : allowed.ToArray();
                where.Add("r.business_unit_id = any(@queueUnits) and r.status = any(@queueStatuses)");
                p.Add("queueUnits", unitIds); p.Add("queueStatuses", statuses);
                break;
            }
        }

        var q = query.Q?.Trim();
        if (!string.IsNullOrEmpty(q))
        {
            p.Add("q", $"%{EscapeLike(q)}%");
            where.Add("""
                (r.number ilike @q or r.notes ilike @q or req.name ilike @q
                 or exists (select 1 from public.requisition_items i where i.requisition_id = r.id and (i.product_code ilike @q or i.product_description ilike @q)))
                """);
        }

        if (query.Filtro is { Count: > 0 } filtro)
            for (var i = 0; i < filtro.Count; i++) where.Add(CondicaoSql(filtro[i], $"f{i}", p));

        await using var conn = await db.OpenConnectionAsync();
        var rows = await conn.QueryAsync<ListRow>(
            $"""
            select r.id, r.number, r.status, r.stage, r.requester_id, r.estimated_total_cents, r.created_at, r.submitted_at,
                   to_char(r.forecast_date, 'YYYY-MM-DD') as forecast_date,
                   to_char(r.purchase_date, 'YYYY-MM-DD') as purchase_date, to_char(r.arrival_date, 'YYYY-MM-DD') as arrival_date,
                   bu.name as unit_name, bu.prefix as unit_prefix, d.name as department_name,
                   coalesce(nullif(trim(req.display_name), ''), req.name) as requester_name,
                   (select count(*) from public.requisition_items i where i.requisition_id = r.id) as item_count,
                   dec.decision_by, dec.decision_at, dec.decision_reason, dec.decision_message
            from public.requisitions r
            join public.business_units bu on bu.id = r.business_unit_id
            join public.departments d on d.id = r.department_id
            join public.users req on req.id = r.requester_id
            -- Quem levou a requisição ao status atual (a recusa, nos Pedidos recusados).
            left join lateral (
                select coalesce(nullif(trim(a.display_name), ''), a.name) as decision_by, e.created_at as decision_at,
                       e.reason as decision_reason, e.message as decision_message
                from public.requisition_events e left join public.users a on a.id = e.actor_id
                where e.requisition_id = r.id and e.to_status = r.status
                order by e.id desc limit 1) dec on r.status in ('RECUSADA', 'DEVOLVIDA', 'CANCELADA')
            where {string.Join(" and ", where)}
            order by r.created_at desc
            limit @take
            """, p);

        return rows.Select(r => new RequisitionRow(
            r.Id, r.Number, r.Status, r.Stage, r.UnitName, r.UnitPrefix, r.DepartmentName, r.RequesterName, r.RequesterId == scopes.UserId,
            (int)r.ItemCount, r.EstimatedTotalCents, Utc(r.CreatedAt), r.SubmittedAt is { } s ? Utc(s) : null, r.ForecastDate,
            r.PurchaseDate, r.ArrivalDate, r.DecisionBy, r.DecisionAt is { } at ? Utc(at) : null,
            r.DecisionMessage is null ? null : Etapas.Motivo(new EventoEtapa(null, r.Status, null, r.DecisionReason, null, default, r.DecisionMessage)))).ToList();
    }

    // Uma condição da janela de filtros -> trecho de SQL com parâmetro (nunca texto do usuário no SQL).
    private static string CondicaoSql(Condicao c, string nome, DynamicParameters p)
    {
        var expr = c.Campo switch
        {
            "status" => "r.status",
            "empresa" => "bu.name",
            "setor" => "d.name",
            "solicitante" => "coalesce(nullif(trim(req.display_name), ''), req.name)",
            "enviada" => "(r.submitted_at at time zone 'America/Sao_Paulo')::date",
            "previsao" => "r.forecast_date",
            "total" => "r.estimated_total_cents",
            _ => throw new ArgumentException("Campo de filtro inválido."),
        };
        var texto = c.Campo is "empresa" or "setor" or "solicitante";
        object Valor(string? v) => c.Campo switch
        {
            "enviada" or "previsao" => Dates.ToDate(v!),
            "total" => long.Parse(v!, System.Globalization.CultureInfo.InvariantCulture),
            _ => v!.Trim(),
        };
        string A() { p.Add(nome, Valor(c.Valor)); return "@" + nome; }
        string B() { p.Add(nome + "b", Valor(c.Valor2)); return "@" + nome + "b"; }

        return c.Operador switch
        {
            Operadores.Contem => Contem(),
            Operadores.Igual when texto => $"lower({expr}) = lower({A()})",
            Operadores.Igual => $"{expr} = {A()}",
            Operadores.Diferente => $"{expr} <> {A()}",
            Operadores.APartir => $"{expr} >= {A()}",
            Operadores.Ate => $"{expr} <= {A()}",
            Operadores.Entre => $"{expr} between {A()} and {B()}",
            _ => throw new ArgumentException("Operador de filtro inválido."),
        };

        string Contem()
        {
            p.Add(nome, $"%{EscapeLike(c.Valor!.Trim())}%");
            return $"{expr} ilike @{nome}";
        }
    }

    private static string EscapeLike(string value) => value.Replace("\\", "\\\\").Replace("%", "\\%").Replace("_", "\\_");

    // ---- Ficha ----

    // Uma requisição que a pessoa pode ver (null = não existe ou não pode), com o que ela pode fazer agora.
    public async Task<RequisitionDetail?> GetAsync(Guid companyId, Scopes scopes, Membership member, Guid id, CancellationToken ct = default, IReadOnlySet<string>? permissoes = null)
    {
        var p = new DynamicParameters();
        p.Add("companyId", companyId);
        p.Add("id", id);
        var visible = VisibleWhere(scopes, p);

        await using var conn = await db.OpenConnectionAsync(ct);
        var r = await conn.QuerySingleOrDefaultAsync<HeaderRow>(
            $"""
            select r.id, r.number, r.status, r.stage, r.requester_id, r.business_unit_id, r.department_id, r.notes,
                   r.estimated_total_cents, r.approved_total_cents, r.purchase_total_cents, r.created_at, r.submitted_at,
                   to_char(r.purchase_date, 'YYYY-MM-DD') as purchase_date, to_char(r.forecast_date, 'YYYY-MM-DD') as forecast_date,
                   to_char(r.arrival_date, 'YYYY-MM-DD') as arrival_date,
                   bu.name as unit_name, bu.prefix as unit_prefix, d.name as department_name,
                   coalesce(nullif(trim(req.display_name), ''), req.name) as requester_name
            from public.requisitions r
            join public.business_units bu on bu.id = r.business_unit_id
            join public.departments d on d.id = r.department_id
            join public.users req on req.id = r.requester_id
            where r.company_id = @companyId and r.id = @id and {visible}
            """, p);
        if (r is null) return null;

        var items = (await conn.QueryAsync<ItemRow>(
            """
            select i.id, i.product_id, i.product_code, i.product_description, i.unit, i.quantity_milli, i.unit_price_cents,
                   i.purchase_unit_price_cents, to_char(i.need_date, 'YYYY-MM-DD') as need_date, i.equipment, i.brand_model,
                   i.use_location, i.use_description, i.photo_path,
                   coalesce((select sum(l.quantity_milli) from public.requisition_receipt_lines l where l.requisition_item_id = i.id), 0)::bigint as received_milli
            from public.requisition_items i
            where i.requisition_id = @id and i.company_id = @companyId
            order by i.created_at
            """, new { id, companyId })).ToList();

        var events = (await conn.QueryAsync<EventRow>(
            """
            select e.id, e.actor_id, coalesce(nullif(trim(a.display_name), ''), a.name) as actor_name, e.from_status, e.to_status, e.message, e.created_at,
                   e.stage, e.reason
            from public.requisition_events e left join public.users a on a.id = e.actor_id
            where e.requisition_id = @id and e.company_id = @companyId
            order by e.created_at, e.id
            """, new { id, companyId })).ToList();
        var managerApprover = Lifecycle.ManagerApprover(events.Select(e => (e.FromStatus, e.ToStatus, e.ActorId)));

        var receipts = await conn.QueryAsync<ReceiptRow>(
            "select id, kind, reverses_id, created_at from public.requisition_receipts where requisition_id = @id and company_id = @companyId",
            new { id, companyId });
        var canUndo = Receipt.LastUndoable(receipts.Select(x => new ReceiptRecord(x.Id, x.Kind, x.ReversesId, Utc(x.CreatedAt)))) is not null;

        // Fotos: bucket privado, link temporário só para quem pode ver.
        var paths = items.Where(i => i.PhotoPath is not null).Select(i => i.PhotoPath!).Distinct().ToList();
        var links = await storage.SignedUrlsAsync(Items.PhotoBucket, paths, PhotoLinkSeconds, ct);

        var anyReceived = items.Any(i => i.ReceivedMilli > 0);
        return new RequisitionDetail(
            r.Id, r.Number, r.Status, r.Stage, r.RequesterId, r.BusinessUnitId, r.DepartmentId,
            r.UnitName, r.UnitPrefix, r.DepartmentName, r.RequesterName, r.RequesterId == scopes.UserId, r.Notes,
            r.EstimatedTotalCents, r.ApprovedTotalCents, r.PurchaseTotalCents, Utc(r.CreatedAt), r.SubmittedAt is { } s ? Utc(s) : null,
            r.PurchaseDate, r.ForecastDate, r.ArrivalDate,
            items.Select(i => new RequisitionItemRow(
                i.Id, i.ProductId, i.ProductCode, i.ProductDescription, i.Unit, i.QuantityMilli, i.ReceivedMilli, i.UnitPriceCents,
                i.PurchaseUnitPriceCents, i.NeedDate, i.Equipment, i.BrandModel, i.UseLocation, i.UseDescription,
                i.PhotoPath is not null && links.TryGetValue(i.PhotoPath, out var url) ? url : null)).ToList(),
            events.Select(e => new RequisitionEventRow(e.Id, e.ActorName, e.FromStatus, e.ToStatus, e.Message, Utc(e.CreatedAt), e.Stage, e.Reason)).ToList(),
            // Botões da ficha: status, empresa e setor (regras das requisições) E a permissão da
            // tela e da ação (grupo + ajustes do usuário).
            Editable: Lifecycle.CanEdit(r.Status, r.RequesterId, scopes.UserId, scopes.Admin) && permissoes.PodeEditarRequisicao(),
            Deletable: Lifecycle.CanDelete(r.Status, r.RequesterId, scopes.UserId, scopes.Admin) && permissoes.Pode(P.Requisicoes, Acao.Excluir),
            Approvable: Access.AwaitsMyApproval(r.Status, r.Stage, r.RequesterId, r.DepartmentId, r.BusinessUnitId, scopes.UserId, member, scopes.Admin, managerApprover)
                        && permissoes.Pode(P.AprovacaoCompras, Acao.Aprovar),
            BuyerActions: Purchase.BuyerActionsFor(r.Status, r.BusinessUnitId, member, anyReceived)
                .Where(a => permissoes.Pode(P.PedidoCompra, P.AcaoDeCompra(a))).ToList(),
            ReceiverActions: Receipt.ReceiverActionsFor(r.Status, r.BusinessUnitId, canUndo, member)
                .Where(a => permissoes.Pode(P.ConferenciaFisica, P.AcaoDeRecebimento(a))).ToList(),
            Etapas.Montar(r.Status, r.Stage,
                events.Select(e => new EventoEtapa(e.FromStatus, e.ToStatus, e.Stage, e.Reason, e.ActorName, Utc(e.CreatedAt), e.Message)).ToList(),
                r.ForecastDate, r.ArrivalDate));
    }

    // ---- Busca do item: só ativos que a empresa da requisição pode comprar ----

    public async Task<IReadOnlyList<ProductOption>> SearchProductsAsync(Guid companyId, Guid businessUnitId, string q, int take = 20)
    {
        await using var conn = await db.OpenConnectionAsync();
        var rows = await conn.QueryAsync<ProductRow>(
            """
            select p.id, p.code, p.description, p.unit, p.reference_price_cents
            from public.products p
            where p.company_id = @companyId and p.active
              and exists (select 1 from public.product_business_units pb where pb.product_id = p.id and pb.business_unit_id = @businessUnitId)
              and (p.code ilike @q or p.description ilike @q)
            order by p.description
            limit @take
            """, new { companyId, businessUnitId, q = $"%{EscapeLike(q)}%", take });
        return rows.Select(x => new ProductOption(x.Id, x.Code, x.Description, x.Unit, x.ReferencePriceCents)).ToList();
    }
}
