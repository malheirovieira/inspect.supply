using System.Data;
using Dapper;
using InspectSupply.Api.Infra;
using InspectSupply.Domain.Common;
using InspectSupply.Domain.Contracts;
using InspectSupply.Domain.Requisicoes;
using Npgsql;

namespace InspectSupply.Api.Requisicoes;

// Ações que gravam nas Requisições. Toda ação confere, no servidor e nesta ordem:
// 1. a sessão (SessionFilter); 2. a permissão da pessoa NAQUELE registro,
// carregada agora do banco; 3. o status (Lifecycle.Decide). O UPDATE repete o
// status esperado no WHERE e a mudança grava o histórico na mesma transação.
public sealed class RequisitionCommands(NpgsqlDataSource db, RequisitionQueries queries, SupabaseStorage storage, ILogger<RequisitionCommands> log)
{
    private static readonly string[] Editable = [Status.Rascunho, Status.Devolvida];
    private const string Changed = "A requisição mudou enquanto você trabalhava nela. Abra de novo e confira.";

    private sealed class ChangedException : Exception;

    // ---- Carga para decidir ----

    private sealed class Loaded
    {
        public Guid Id { get; set; } public string? Number { get; set; } public string Status { get; set; } = ""; public string? Stage { get; set; }
        public Guid RequesterId { get; set; } public Guid BusinessUnitId { get; set; } public Guid DepartmentId { get; set; }
        public bool RequesterIsManager { get; set; } public bool RequesterIsDirector { get; set; }
        public long EstimatedTotalCents { get; set; } public long? ApprovedTotalCents { get; set; } public long? PurchaseTotalCents { get; set; }
        public string? PurchaseDate { get; set; } public string? ForecastDate { get; set; }
        public string Prefix { get; set; } = ""; public bool UnitActive { get; set; } public bool DepartmentActive { get; set; }
        public long BuyerLimitCents { get; set; } public long ManagerLimitCents { get; set; }
        public List<LoadedItem> Items { get; set; } = [];
        public Limits Limits => new(BuyerLimitCents, ManagerLimitCents);
        public bool AnyReceived => Items.Any(i => i.ReceivedMilli > 0);
        public string Label => Number ?? "A requisição";
    }

    private sealed class LoadedItem { public Guid Id { get; set; } public string ProductCode { get; set; } = ""; public string Unit { get; set; } = ""; public long QuantityMilli { get; set; } public long ReceivedMilli { get; set; } public string? PhotoPath { get; set; } }

    private static async Task<Loaded?> LoadAsync(IDbConnection conn, Guid companyId, Guid id)
    {
        var req = await conn.QuerySingleOrDefaultAsync<Loaded>(
            """
            select r.id, r.number, r.status, r.stage, r.requester_id, r.business_unit_id, r.department_id,
                   r.requester_is_manager, r.requester_is_director, r.estimated_total_cents, r.approved_total_cents, r.purchase_total_cents,
                   to_char(r.purchase_date, 'YYYY-MM-DD') as purchase_date, to_char(r.forecast_date, 'YYYY-MM-DD') as forecast_date,
                   bu.prefix, bu.active as unit_active, bu.buyer_limit_cents, bu.manager_limit_cents, d.active as department_active
            from public.requisitions r
            join public.business_units bu on bu.id = r.business_unit_id
            join public.departments d on d.id = r.department_id
            where r.id = @id and r.company_id = @companyId
            """, new { id, companyId });
        if (req is null) return null;
        req.Items = (await conn.QueryAsync<LoadedItem>(
            """
            select i.id, i.product_code, i.unit, i.quantity_milli, i.photo_path,
                   coalesce((select sum(l.quantity_milli) from public.requisition_receipt_lines l where l.requisition_item_id = i.id), 0)::bigint as received_milli
            from public.requisition_items i where i.requisition_id = @id and i.company_id = @companyId order by i.created_at
            """, new { id, companyId })).ToList();
        return req;
    }

    private static Task<long> ManagersAsync(IDbConnection conn, Guid companyId, Guid departmentId) =>
        conn.ExecuteScalarAsync<long>(
            "select count(*) from public.department_members m join public.users u on u.id = m.user_id where m.company_id = @companyId and m.department_id = @departmentId and m.is_manager and u.active",
            new { companyId, departmentId });

    private static RequisitionState State(Loaded r, bool sectorHasManager, bool? anyReceived = null) => new(
        r.Status, r.Stage, r.RequesterId, new RequesterRole(r.RequesterIsManager, r.RequesterIsDirector), sectorHasManager,
        r.Items.Count, r.EstimatedTotalCents, r.ApprovedTotalCents, anyReceived ?? r.AnyReceived, r.PurchaseTotalCents);

    private static ActionResult FailDecision(Decision decision, bool hasReason) =>
        ActionResult.Fail(decision.Error!, hasReason && decision.Error!.StartsWith("Informe o motivo", StringComparison.Ordinal)
            ? new Dictionary<string, string> { ["reason"] = decision.Error! } : null);

    // stage e reason (migration 0010): a etapa da decisão ou do envio e o motivo informado.
    private static Task AddEventAsync(IDbConnection conn, IDbTransaction tx, Guid companyId, Guid requisitionId, Guid actorId, string? from, string to, string message,
        string? stage = null, string? reason = null) =>
        conn.ExecuteAsync(
            """
            insert into public.requisition_events (requisition_id, company_id, actor_id, from_status, to_status, message, stage, reason)
            values (@requisitionId, @companyId, @actorId, @from, @to, @message, @stage, @reason)
            """,
            new { requisitionId, companyId, actorId, from, to, message, stage, reason = string.IsNullOrWhiteSpace(reason) ? null : reason.Trim() }, tx);

    // Motivo informado na ação, para a coluna própria do histórico.
    private static string? ReasonOf(LifecycleAction action) => action switch
    {
        LifecycleAction.Reprovar a => a.Reason,
        LifecycleAction.Recusar a => a.Reason,
        LifecycleAction.Devolver a => a.Reason,
        LifecycleAction.Cancelar a => a.Reason,
        LifecycleAction.AlterarPrevisao a => a.Reason,
        LifecycleAction.Reabrir a => a.Reason,
        LifecycleAction.DesfazerRecebimento a => a.Reason,
        _ => null,
    };

    private static RequisitionChange Change(Session s, Loaded r, string to, string? stage) =>
        new(s.CompanyId, r.Id, r.Number, r.BusinessUnitId, r.DepartmentId, r.RequesterId, s.UserId, r.Status, to, stage);

    // Executa a gravação numa transação; 0 linhas no UPDATE = alguém mudou antes.
    private async Task<ActionResult> InTransactionAsync(NpgsqlConnection conn, Func<NpgsqlTransaction, Task> work, Func<ActionResult> done, string failure = "Não foi possível registrar. Tente novamente.",
        string changed = Changed)
    {
        await using var tx = await conn.BeginTransactionAsync();
        try
        {
            await work(tx);
            await tx.CommitAsync();
            return done();
        }
        catch (ChangedException)
        {
            await tx.RollbackAsync();
            return ActionResult.Fail(changed);
        }
        catch (NpgsqlException ex)
        {
            log.LogError(ex, "Falha ao gravar requisição");
            await tx.RollbackAsync();
            return ActionResult.Fail(failure);
        }
    }

    // =====================================================================
    // Solicitante
    // =====================================================================

    // Requisição da conta que a pessoa pode editar agora (dono, em Rascunho ou Devolvida).
    private sealed class EditableRow { public Guid Id { get; set; } public string Status { get; set; } = ""; public Guid RequesterId { get; set; } public Guid BusinessUnitId { get; set; } }

    private static async Task<EditableRow?> LoadEditableAsync(IDbConnection conn, Session s, Guid id)
    {
        var req = await conn.QuerySingleOrDefaultAsync<EditableRow>(
            "select id, status, requester_id, business_unit_id from public.requisitions where id = @id and company_id = @companyId",
            new { id, companyId = s.CompanyId });
        return req is not null && Lifecycle.CanEdit(req.Status, req.RequesterId, s.UserId, s.Role == Roles.Admin) ? req : null;
    }

    // Total recalculado a partir dos itens gravados, na mesma transação.
    private sealed class TotalItem { public long QuantityMilli { get; set; } public long UnitPriceCents { get; set; } }

    private static async Task RefreshTotalAsync(IDbConnection conn, IDbTransaction tx, Guid id, Guid companyId)
    {
        var items = await conn.QueryAsync<TotalItem>("select quantity_milli, unit_price_cents from public.requisition_items where requisition_id = @id and company_id = @companyId", new { id, companyId }, tx);
        var total = Items.RequisitionTotal(items.Select(i => (i.QuantityMilli, i.UnitPriceCents)));
        var updated = await conn.ExecuteAsync(
            "update public.requisitions set estimated_total_cents = @total, updated_at = now() where id = @id and company_id = @companyId and status = any(@editable)",
            new { total, id, companyId, editable = Editable }, tx);
        if (updated == 0) throw new ChangedException();
    }

    private static readonly ActionResult Locked = ActionResult.Fail("Esta requisição não pode mais ser editada.");

    public async Task<ActionResult> CreateDraftAsync(Session s, CreateDraftRequest input)
    {
        await using var conn = await db.OpenConnectionAsync();
        var member = await queries.LoadMembershipAsync(conn, s.CompanyId, s.UserId, s.Role);
        var unitIds = (await conn.QueryAsync<Guid>(
            """
            select dbu.business_unit_id from public.departments d
            join public.department_business_units dbu on dbu.department_id = d.id and dbu.company_id = d.company_id
            join public.business_units bu on bu.id = dbu.business_unit_id and bu.active
            where d.id = @departmentId and d.company_id = @companyId and d.active
            """, new { departmentId = input.DepartmentId, companyId = s.CompanyId })).ToList();
        var departmentExists = await conn.ExecuteScalarAsync<bool>(
            "select exists (select 1 from public.departments where id = @departmentId and company_id = @companyId and active)",
            new { departmentId = input.DepartmentId, companyId = s.CompanyId });
        if (!departmentExists) return ActionResult.Fail("Escolha o setor.", new Dictionary<string, string> { ["department"] = "Escolha o setor." });
        if (!Access.CanRequestIn(member, input.BusinessUnitId, input.DepartmentId, unitIds))
            return ActionResult.Fail("Você não pode abrir requisição nesta empresa e setor. Fale com o administrador.");

        // Já há rascunho vazio desta empresa: reabre esse em vez de criar outro.
        var empty = await conn.QueryFirstOrDefaultAsync<Guid?>(
            """
            select r.id from public.requisitions r
            where r.company_id = @companyId and r.requester_id = @userId and r.business_unit_id = @unitId and r.status = 'RASCUNHO'
              and not exists (select 1 from public.requisition_items i where i.requisition_id = r.id)
            limit 1
            """, new { companyId = s.CompanyId, userId = s.UserId, unitId = input.BusinessUnitId });
        if (empty is { } emptyId) return ActionResult.Success(emptyId, "Você já tinha um rascunho vazio desta empresa: ele foi aberto.");

        var drafts = await conn.ExecuteScalarAsync<long>(
            "select count(*) from public.requisitions where company_id = @companyId and requester_id = @userId and status = 'RASCUNHO'",
            new { companyId = s.CompanyId, userId = s.UserId });
        if (drafts >= Items.MaxDrafts) return ActionResult.Fail($"Você já tem {Items.MaxDrafts} rascunhos. Envie ou exclua um deles antes de criar outro.");

        Guid newId = default;
        return await InTransactionAsync(conn, async tx =>
        {
            newId = await conn.ExecuteScalarAsync<Guid>(
                "insert into public.requisitions (company_id, business_unit_id, department_id, requester_id) values (@companyId, @unitId, @departmentId, @userId) returning id",
                new { companyId = s.CompanyId, unitId = input.BusinessUnitId, departmentId = input.DepartmentId, userId = s.UserId }, tx);
            await AddEventAsync(conn, tx, s.CompanyId, newId, s.UserId, null, Status.Rascunho, "Rascunho criado.");
        }, () => ActionResult.Success(newId), "Não foi possível criar a requisição. Tente novamente.");
    }

    public async Task<ActionResult> SaveNotesAsync(Session s, Guid id, string? notes)
    {
        await using var conn = await db.OpenConnectionAsync();
        var req = await LoadEditableAsync(conn, s, id);
        if (req is null) return Locked;
        var check = Items.ValidateNotes(notes);
        if (!check.Ok) return ActionResult.Fail(check.Error!, new Dictionary<string, string> { ["notes"] = check.Error! });
        var updated = await conn.ExecuteAsync(
            "update public.requisitions set notes = @notes, updated_at = now() where id = @id and company_id = @companyId and (requester_id = @userId or @admin) and status = any(@editable)",
            new { notes = check.Value, id, companyId = s.CompanyId, userId = s.UserId, admin = s.Role == Roles.Admin, editable = Editable });
        return updated == 0 ? Locked : ActionResult.Success(id);
    }

    public async Task<IReadOnlyList<ProductOption>> SearchProductsAsync(Session s, Guid requisitionId, string? q)
    {
        var text = (q ?? "").Trim();
        if (text.Length < Items.MinProductSearch || text.Length > 80) return [];
        await using var conn = await db.OpenConnectionAsync();
        var req = await LoadEditableAsync(conn, s, requisitionId);
        return req is null ? [] : await queries.SearchProductsAsync(s.CompanyId, req.BusinessUnitId, text);
    }

    public sealed record PhotoUpload(string ContentType, byte[] Bytes);

    private sealed class ExistingItem { public Guid Id { get; set; } public Guid ProductId { get; set; } public string? PhotoPath { get; set; } }
    private sealed class ProductPick { public Guid Id { get; set; } public string Code { get; set; } = ""; public string Description { get; set; } = ""; public string Unit { get; set; } = ""; }

    // itemId nulo = item novo. removePhoto apaga a foto atual (sem enviar outra).
    public async Task<ActionResult> SaveItemAsync(Session s, Guid requisitionId, Guid? itemId, ItemInput input, PhotoUpload? photo, bool removePhoto, CancellationToken ct)
    {
        await using var conn = await db.OpenConnectionAsync(ct);
        var req = await LoadEditableAsync(conn, s, requisitionId);
        if (req is null) return Locked;

        var existing = itemId is { } iid
            ? await conn.QuerySingleOrDefaultAsync<ExistingItem>(
                "select id, product_id, photo_path from public.requisition_items where id = @iid and requisition_id = @requisitionId and company_id = @companyId",
                new { iid, requisitionId, companyId = s.CompanyId })
            : null;
        if (itemId is not null && existing is null) return ActionResult.Fail("Item não encontrado.");

        // Produto: ativo e liberado para a empresa. Mantido o mesmo produto de um
        // item já gravado, vale mesmo que tenha sido inativado depois.
        ProductPick? product = null;
        if (Guid.TryParse(input.ProductId, out var productId))
        {
            product = existing?.ProductId == productId
                ? await conn.QuerySingleOrDefaultAsync<ProductPick>("select id, code, description, unit from public.products where id = @productId and company_id = @companyId", new { productId, companyId = s.CompanyId })
                : await conn.QuerySingleOrDefaultAsync<ProductPick>(
                    """
                    select p.id, p.code, p.description, p.unit from public.products p
                    where p.id = @productId and p.company_id = @companyId and p.active
                      and exists (select 1 from public.product_business_units pb where pb.product_id = p.id and pb.business_unit_id = @unitId)
                    """, new { productId, companyId = s.CompanyId, unitId = req.BusinessUnitId });
        }

        var result = Items.Validate(input, Dates.TodayIso(), product?.Unit);
        if (!result.Ok) return ActionResult.Fail("Confira os campos destacados.", result.Errors);

        // Foto: tipo e tamanho e, de verdade, a assinatura dos bytes.
        string? newPhotoPath = null;
        if (photo is { Bytes.Length: > 0 })
        {
            var invalid = Items.ValidatePhoto(photo.ContentType, photo.Bytes.LongLength);
            if (invalid is not null) return ActionResult.Fail(invalid, new Dictionary<string, string> { ["photo"] = invalid });
            var realType = Items.SniffImageType(photo.Bytes);
            if (realType is null)
            {
                const string notImage = "O arquivo não parece ser uma foto PNG, JPG ou WebP.";
                return ActionResult.Fail(notImage, new Dictionary<string, string> { ["photo"] = notImage });
            }
            newPhotoPath = $"{s.CompanyId}/{req.Id}/{Guid.NewGuid()}.{Items.ExtensionFor(realType)}";
            if (!await storage.UploadAsync(Items.PhotoBucket, newPhotoPath, photo.Bytes, realType, ct))
                return ActionResult.Fail("Não foi possível enviar a foto. Tente novamente.", new Dictionary<string, string> { ["photo"] = "Não foi possível enviar a foto." });
        }
        var photoPath = newPhotoPath ?? (removePhoto ? null : existing?.PhotoPath);

        var d = result.Data!;
        var data = new
        {
            productId = product!.Id, productCode = product.Code, productDescription = product.Description, unit = product.Unit,
            quantityMilli = d.QuantityMilli, unitPriceCents = d.UnitPriceCents, needDate = Dates.ToDate(d.NeedDate),
            equipment = d.Equipment, brandModel = d.BrandModel, useLocation = d.UseLocation, useDescription = d.UseDescription, photoPath,
            itemId = existing?.Id, requisitionId = req.Id, companyId = s.CompanyId,
        };

        Guid savedId = existing?.Id ?? default;
        var outcome = await InTransactionAsync(conn, async tx =>
        {
            if (existing is not null)
            {
                await conn.ExecuteAsync(
                    """
                    update public.requisition_items set product_id = @productId, product_code = @productCode, product_description = @productDescription,
                      unit = @unit, quantity_milli = @quantityMilli, unit_price_cents = @unitPriceCents, need_date = @needDate, equipment = @equipment,
                      brand_model = @brandModel, use_location = @useLocation, use_description = @useDescription, photo_path = @photoPath, updated_at = now()
                    where id = @itemId and requisition_id = @requisitionId and company_id = @companyId
                    """, data, tx);
            }
            else
            {
                savedId = await conn.ExecuteScalarAsync<Guid>(
                    """
                    insert into public.requisition_items (requisition_id, company_id, product_id, product_code, product_description, unit, quantity_milli,
                      unit_price_cents, need_date, equipment, brand_model, use_location, use_description, photo_path)
                    values (@requisitionId, @companyId, @productId, @productCode, @productDescription, @unit, @quantityMilli,
                      @unitPriceCents, @needDate, @equipment, @brandModel, @useLocation, @useDescription, @photoPath)
                    returning id
                    """, data, tx);
            }
            await RefreshTotalAsync(conn, tx, req.Id, s.CompanyId);
        }, () => ActionResult.Success(savedId), "Não foi possível salvar o item. Tente novamente.");

        if (outcome.Ok)
        {
            // Foto trocada ou removida: apaga a antiga.
            if (existing?.PhotoPath is { } old && old != photoPath) await storage.RemoveAsync(Items.PhotoBucket, [old], ct);
        }
        else if (newPhotoPath is not null)
        {
            await storage.RemoveAsync(Items.PhotoBucket, [newPhotoPath], ct);
        }
        return outcome.Ok || outcome.Message != Changed ? outcome : Locked;
    }

    public async Task<ActionResult> RemoveItemAsync(Session s, Guid requisitionId, Guid itemId, CancellationToken ct)
    {
        await using var conn = await db.OpenConnectionAsync(ct);
        var req = await LoadEditableAsync(conn, s, requisitionId);
        if (req is null) return Locked;
        var item = await conn.QuerySingleOrDefaultAsync<ExistingItem>(
            "select id, product_id, photo_path from public.requisition_items where id = @itemId and requisition_id = @requisitionId and company_id = @companyId",
            new { itemId, requisitionId, companyId = s.CompanyId });
        if (item is null) return ActionResult.Fail("Item não encontrado.");

        var outcome = await InTransactionAsync(conn, async tx =>
        {
            await conn.ExecuteAsync("delete from public.requisition_items where id = @id and company_id = @companyId", new { id = item.Id, companyId = s.CompanyId }, tx);
            await RefreshTotalAsync(conn, tx, req.Id, s.CompanyId);
        }, () => ActionResult.Success(req.Id));
        if (!outcome.Ok) return Locked;
        if (item.PhotoPath is not null) await storage.RemoveAsync(Items.PhotoBucket, [item.PhotoPath], ct);
        return outcome;
    }

    // Excluir rascunho: só o dono, só o Rascunho, que ainda não tem número.
    public async Task<ActionResult> DeleteDraftAsync(Session s, Guid id, CancellationToken ct)
    {
        await using var conn = await db.OpenConnectionAsync(ct);
        var req = await LoadAsync(conn, s.CompanyId, id);
        const string onlyDraft = "Só o seu rascunho pode ser excluído.";
        var admin = s.Role == Roles.Admin;
        if (req is null || !Lifecycle.CanDelete(req.Status, req.RequesterId, s.UserId, admin)) return ActionResult.Fail(onlyDraft);
        var deleted = await conn.ExecuteAsync(
            "delete from public.requisitions where id = @id and company_id = @companyId and (requester_id = @userId or @admin) and status = 'RASCUNHO'",
            new { id, companyId = s.CompanyId, userId = s.UserId, admin });
        if (deleted == 0) return ActionResult.Fail(onlyDraft);
        await storage.RemoveAsync(Items.PhotoBucket, req.Items.Where(i => i.PhotoPath is not null).Select(i => i.PhotoPath!).ToList(), ct);
        return ActionResult.Success(id);
    }

    public async Task<ActionResult> SendAsync(Session s, Guid id)
    {
        await using var conn = await db.OpenConnectionAsync();
        var req = await LoadAsync(conn, s.CompanyId, id);
        if (req is null) return ActionResult.Fail("Requisição não encontrada.");

        var member = await queries.LoadMembershipAsync(conn, s.CompanyId, s.UserId, s.Role);
        var managers = await ManagersAsync(conn, s.CompanyId, req.DepartmentId);
        var unitIds = await conn.QueryAsync<Guid>("select business_unit_id from public.department_business_units where department_id = @departmentId and company_id = @companyId", new { departmentId = req.DepartmentId, companyId = s.CompanyId });
        var canCreate = req.UnitActive && req.DepartmentActive && Access.CanRequestIn(member, req.BusinessUnitId, req.DepartmentId, unitIds);
        // O administrador pode enviar a requisição de outra pessoa (decisão de 03/12/2026): o papel
        // no setor, que decide a faixa de aprovação, é sempre o de quem criou.
        var admin = s.Role == Roles.Admin;
        var requesterMember = req.RequesterId == s.UserId ? member : await queries.LoadMembershipAsync(conn, s.CompanyId, req.RequesterId,
            await conn.ExecuteScalarAsync<string>("select role from public.users where id = @id and company_id = @companyId", new { id = req.RequesterId, companyId = s.CompanyId }) ?? "");
        // Gestor é do setor; Diretoria é da empresa (decisão de 04/12/2026).
        var role = new RequesterRole(requesterMember.In(req.DepartmentId)?.IsManager ?? false, requesterMember.IsDirectorIn(req.BusinessUnitId));
        var total = req.EstimatedTotalCents;
        var today = Dates.TodayIso();

        var decision = Lifecycle.Decide(
            new RequisitionState(req.Status, null, req.RequesterId, role, managers > 0, req.Items.Count, total, null, false),
            new Actor(s.UserId, CanCreate: canCreate, IsManager: role.IsManager, IsDirector: role.IsDirector, IsAdmin: admin),
            new LifecycleAction.Enviar(),
            new LifecycleContext(today, req.Limits));
        if (!decision.Ok) return ActionResult.Fail(decision.Error!);

        var number = req.Number;
        return await InTransactionAsync(conn, async tx =>
        {
            // Número só no primeiro envio; a Devolvida reenviada mantém o dela.
            if (number is null)
            {
                var year = int.Parse(today[..4]);
                var last = await conn.ExecuteScalarAsync<int>(
                    """
                    insert into public.requisition_counters (business_unit_id, company_id, year, last_number)
                    values (@unitId, @companyId, @year, 1)
                    on conflict (business_unit_id, year) do update set last_number = public.requisition_counters.last_number + 1
                    returning last_number
                    """, new { unitId = req.BusinessUnitId, companyId = s.CompanyId, year = (short)year }, tx);
                number = RequisitionNumber.Build(req.Prefix, last, year);
            }
            var updated = await conn.ExecuteAsync(
                """
                update public.requisitions set number = @number, status = @status, stage = @stage, submitted_at = now(), updated_at = now(),
                  requester_is_manager = @isManager, requester_is_director = @isDirector, approved_total_cents = @approved
                where id = @id and company_id = @companyId and (requester_id = @userId or @admin) and status = @expected
                """,
                new
                {
                    number, status = decision.NextStatus, stage = decision.NextStage, isManager = role.IsManager, isDirector = role.IsDirector,
                    // Na alçada do comprador não há etapa de aprovação: o estimado já vale como aprovado.
                    approved = decision.NextStatus == Status.AguardandoCompra ? total : (long?)null,
                    id, companyId = s.CompanyId, userId = s.UserId, admin, expected = req.Status,
                }, tx);
            if (updated == 0) throw new ChangedException();
            await AddEventAsync(conn, tx, s.CompanyId, req.Id, s.UserId, req.Status, decision.NextStatus, decision.Event, decision.NextStage);
            await RequisitionNotifier.NotifyAsync(conn, tx, Change(s, req, decision.NextStatus, decision.NextStage) with { Number = number });
        }, () => ActionResult.Success(req.Id, decision.NextStage is null
                ? $"Requisição {number} enviada para Compras."
                : $"Requisição {number} enviada para aprovação {(decision.NextStage == Stage.Gestor ? "do gestor do setor" : "da Diretoria")}."),
           "Não foi possível enviar. Tente novamente.");
    }

    // =====================================================================
    // Aprovações: gestor do setor e depois Diretoria (diretor do setor)
    // =====================================================================

    // A etapa é conferida em Lifecycle.Decide (quem aprova a etapa atual) e de novo
    // no UPDATE (status e etapa esperados no WHERE); o histórico grava a etapa no texto.

    // Decisão da etapa: aprovar, devolver para correção ou recusar (decisão de 08/12/2026).
    public enum DecisionKind { Aprovar, Devolver, Recusar }

    // Outra pessoa decidiu a mesma etapa antes (ou clique duplo): o UPDATE não acha a etapa esperada.
    private const string AlreadyDecided = "Outra pessoa já decidiu esta requisição. A tela foi atualizada com a situação atual.";

    // expectedStage: a etapa que a pessoa viu na tela; se mudou, a decisão é recusada com o aviso.
    public async Task<ActionResult> DecideApprovalAsync(Session s, Guid id, DecisionKind kind, string? reason = null, string? expectedStage = null)
    {
        await using var conn = await db.OpenConnectionAsync();
        var req = await LoadAsync(conn, s.CompanyId, id);
        if (req is null) return ActionResult.Fail("Requisição não encontrada.");
        var member = await queries.LoadMembershipAsync(conn, s.CompanyId, s.UserId, s.Role);
        var stage = expectedStage is Stage.Gestor or Stage.Diretor ? expectedStage : null;
        LifecycleAction action = kind switch
        {
            DecisionKind.Devolver => new LifecycleAction.Reprovar(Clip(reason), stage),
            DecisionKind.Recusar => new LifecycleAction.Recusar(Clip(reason), stage),
            _ => new LifecycleAction.Aprovar(stage),
        };
        // Quem aprovou como gestor nesta rodada não decide pela Diretoria (sempre duas pessoas).
        var events = await conn.QueryAsync<(string? From, string To, Guid? ActorId)>(
            "select from_status, to_status, actor_id from public.requisition_events where requisition_id = @id and company_id = @companyId order by created_at, id",
            new { id, companyId = s.CompanyId });

        var decision = Lifecycle.Decide(
            State(req, sectorHasManager: true, anyReceived: false) with { ManagerApproverId = Lifecycle.ManagerApprover(events) },
            new Actor(s.UserId, IsManager: member.In(req.DepartmentId)?.IsManager ?? false, IsDirector: member.IsDirectorIn(req.BusinessUnitId), IsAdmin: s.Role == Roles.Admin),
            action, new LifecycleContext(Dates.TodayIso(), req.Limits));
        if (!decision.Ok) return FailDecision(decision, kind != DecisionKind.Aprovar);

        return await InTransactionAsync(conn, async tx =>
        {
            var p = new { id, companyId = s.CompanyId, stage = req.Stage, status = decision.NextStatus, nextStage = decision.NextStage, approved = req.PurchaseTotalCents ?? req.EstimatedTotalCents };
            // Todos repetem status e etapa esperados no WHERE: a primeira decisão vale, a segunda não acha a linha.
            var updated = decision.NextStatus switch
            {
                // Gestor aprovou: segue para a Diretoria, ainda sem total aprovado.
                Status.EmAprovacao => await conn.ExecuteAsync("update public.requisitions set stage = @nextStage, updated_at = now() where id = @id and company_id = @companyId and status = 'EM_APROVACAO' and stage = @stage", p, tx),
                // Liberada para Compras: o estimado vira o aprovado (teto da compra). Na nova
                // aprovação por compra acima do aprovado, vale o total da compra.
                Status.AguardandoCompra => await conn.ExecuteAsync("update public.requisitions set status = @status, stage = null, approved_total_cents = @approved, updated_at = now() where id = @id and company_id = @companyId and status = 'EM_APROVACAO' and stage = @stage", p, tx),
                // Recusada: o pedido termina; a etapa da recusa fica em stage; sem aprovação nem dados de compra.
                Status.Recusada => await conn.ExecuteAsync("update public.requisitions set status = @status, stage = @nextStage, approved_total_cents = null, purchase_total_cents = null, purchase_date = null, forecast_date = null, updated_at = now() where id = @id and company_id = @companyId and status = 'EM_APROVACAO' and stage = @stage", p, tx),
                // Devolvida para correção: volta ao solicitante sem aprovação nem dados de compra.
                _ => await conn.ExecuteAsync("update public.requisitions set status = @status, stage = null, approved_total_cents = null, purchase_total_cents = null, purchase_date = null, forecast_date = null, updated_at = now() where id = @id and company_id = @companyId and status = 'EM_APROVACAO' and stage = @stage", p, tx),
            };
            if (updated == 0) throw new ChangedException();
            if (decision.NextStatus is Status.Devolvida or Status.Recusada) await ClearPurchaseAsync(conn, tx, id, s.CompanyId);
            await AddEventAsync(conn, tx, s.CompanyId, id, s.UserId, req.Status, decision.NextStatus, decision.Event, req.Stage, ReasonOf(action));
            await RequisitionNotifier.NotifyAsync(conn, tx, Change(s, req, decision.NextStatus, decision.NextStage));
        }, () => ActionResult.Success(id, decision.NextStatus switch
            {
                Status.EmAprovacao => $"{req.Label} aprovada e enviada para a Diretoria.",
                Status.AguardandoCompra => $"{req.Label} aprovada e liberada para Compras.",
                Status.Recusada => $"{req.Label} recusada. O pedido foi encerrado.",
                _ => $"{req.Label} devolvida ao solicitante para correção.",
            }),
           "Não foi possível registrar a decisão. Tente novamente.", AlreadyDecided);
    }

    // =====================================================================
    // Fila de compras (quem tem "comprar" na empresa da requisição)
    // =====================================================================

    private static string Clip(string? value, int max = 500)
    {
        var text = (value ?? "").Trim();
        return text.Length > max ? text[..max] : text;
    }

    private static Task ClearPurchaseAsync(IDbConnection conn, IDbTransaction tx, Guid id, Guid companyId) =>
        conn.ExecuteAsync("update public.requisition_items set purchase_unit_price_cents = null where requisition_id = @id and company_id = @companyId", new { id, companyId }, tx);

    // Decide com as permissões de agora e grava: `write` faz o UPDATE (com o status esperado).
    private async Task<ActionResult> RunBuyerAsync(
        Session s, Guid id, Func<Loaded, LifecycleAction> action,
        Func<NpgsqlConnection, NpgsqlTransaction, Loaded, Decision, Task<int>> write,
        Func<Loaded, Decision, string> done, Func<Loaded, string, string>? eventText = null, Loaded? preloaded = null)
    {
        await using var conn = await db.OpenConnectionAsync();
        var req = preloaded ?? await LoadAsync(conn, s.CompanyId, id);
        if (req is null) return ActionResult.Fail("Requisição não encontrada.");
        var member = await queries.LoadMembershipAsync(conn, s.CompanyId, s.UserId, s.Role);
        var managers = await ManagersAsync(conn, s.CompanyId, req.DepartmentId);
        var lifecycleAction = action(req);
        var decision = Lifecycle.Decide(
            State(req, managers > 0), new Actor(s.UserId, CanBuy: member.CanBuyIn(req.BusinessUnitId)),
            lifecycleAction, new LifecycleContext(Dates.TodayIso(), req.Limits));
        if (!decision.Ok) return FailDecision(decision, lifecycleAction is not LifecycleAction.Comprar);

        return await InTransactionAsync(conn, async tx =>
        {
            if (await write(conn, tx, req, decision) == 0) throw new ChangedException();
            await AddEventAsync(conn, tx, s.CompanyId, req.Id, s.UserId, req.Status, decision.NextStatus, eventText?.Invoke(req, decision.Event) ?? decision.Event,
                decision.NextStage, ReasonOf(lifecycleAction));
            await RequisitionNotifier.NotifyAsync(conn, tx, Change(s, req, decision.NextStatus, decision.NextStage));
        }, () => ActionResult.Success(req.Id, done(req, decision)));
    }

    public async Task<ActionResult> PurchaseAsync(Session s, Guid id, PurchaseRequest input)
    {
        Loaded? req;
        await using (var conn = await db.OpenConnectionAsync()) req = await LoadAsync(conn, s.CompanyId, id);
        if (req is null) return ActionResult.Fail("Requisição não encontrada.");

        var prices = (input.Prices ?? []).ToDictionary(kv => kv.Key, kv => Clip(kv.Value, 30));
        var (data, errors) = Purchase.Validate(
            new PurchaseInput(Clip(input.PurchaseDate, 10), Clip(input.ForecastDate, 10), prices),
            req.Items.Select(i => (i.Id, i.QuantityMilli)).ToList(), Dates.TodayIso());
        if (data is null) return ActionResult.Fail("Confira os campos destacados.", errors);

        return await RunBuyerAsync(s, id,
            _ => new LifecycleAction.Comprar(data.PurchaseDate, data.ForecastDate, data.Total),
            async (conn, tx, r, decision) =>
            {
                var updated = await conn.ExecuteAsync(
                    """
                    update public.requisitions set status = @status, stage = @stage, purchase_date = @purchaseDate, forecast_date = @forecastDate,
                      purchase_total_cents = @total, updated_at = now()
                    where id = @id and company_id = @companyId and status = 'AGUARDANDO_COMPRA'
                    """,
                    new { status = decision.NextStatus, stage = decision.NextStage, purchaseDate = Dates.ToDate(data.PurchaseDate), forecastDate = Dates.ToDate(data.ForecastDate), total = data.Total, id = r.Id, companyId = s.CompanyId }, tx);
                if (updated == 0) return 0;
                foreach (var item in r.Items)
                    await conn.ExecuteAsync(
                        "update public.requisition_items set purchase_unit_price_cents = @price, updated_at = now() where id = @itemId and requisition_id = @id and company_id = @companyId",
                        new { price = data.Prices[item.Id], itemId = item.Id, id = r.Id, companyId = s.CompanyId }, tx);
                return updated;
            },
            (r, decision) => decision.Reapproval
                ? $"Valor acima do aprovado: {r.Label} voltou para aprovação {(decision.NextStage == Stage.Gestor ? "do gestor do setor" : "da Diretoria")}."
                : $"{r.Label} comprada.",
            preloaded: req);
    }

    public Task<ActionResult> ReturnAsync(Session s, Guid id, string? reason) =>
        RunBuyerAsync(s, id, _ => new LifecycleAction.Devolver(Clip(reason)),
            async (conn, tx, r, decision) =>
            {
                var updated = await conn.ExecuteAsync(
                    "update public.requisitions set status = @status, stage = null, approved_total_cents = null, purchase_total_cents = null, purchase_date = null, forecast_date = null, updated_at = now() where id = @id and company_id = @companyId and status = 'AGUARDANDO_COMPRA'",
                    new { status = decision.NextStatus, id = r.Id, companyId = s.CompanyId }, tx);
                if (updated > 0) await ClearPurchaseAsync(conn, tx, r.Id, s.CompanyId);
                return updated;
            },
            (r, _) => $"{r.Label} devolvida ao solicitante.");

    public Task<ActionResult> CancelAsync(Session s, Guid id, string? reason) =>
        RunBuyerAsync(s, id, _ => new LifecycleAction.Cancelar(Clip(reason)),
            (conn, tx, r, decision) => conn.ExecuteAsync(
                "update public.requisitions set status = @status, stage = null, updated_at = now() where id = @id and company_id = @companyId and status = @expected and stage is not distinct from @expectedStage",
                new { status = decision.NextStatus, id = r.Id, companyId = s.CompanyId, expected = r.Status, expectedStage = r.Stage }, tx),
            (r, _) => $"{r.Label} cancelada.");

    public Task<ActionResult> ChangeForecastAsync(Session s, Guid id, ForecastRequest input)
    {
        var forecast = Clip(input.ForecastDate, 10);
        return RunBuyerAsync(s, id, _ => new LifecycleAction.AlterarPrevisao(forecast, Clip(input.Reason)),
            (conn, tx, r, _) => conn.ExecuteAsync(
                "update public.requisitions set forecast_date = @forecast, updated_at = now() where id = @id and company_id = @companyId and status = @expected",
                new { forecast = Dates.ToDate(forecast), id = r.Id, companyId = s.CompanyId, expected = r.Status }, tx),
            (_, _) => "Previsão de chegada alterada.",
            (r, ev) => r.ForecastDate is { } previous ? $"{ev} Previsão anterior: {Dates.Br(previous)}." : ev);
    }

    // Comprada → Aguardando compra: limpa a compra (os valores dos itens ficam
    // como sugestão para a nova compra). Cancelada → a alçada é recalculada.
    public Task<ActionResult> ReopenAsync(Session s, Guid id, string? reason) =>
        RunBuyerAsync(s, id, _ => new LifecycleAction.Reabrir(Clip(reason)),
            (conn, tx, r, decision) => r.Status == Status.Comprada
                ? conn.ExecuteAsync(
                    "update public.requisitions set status = @status, stage = null, purchase_date = null, forecast_date = null, purchase_total_cents = null, updated_at = now() where id = @id and company_id = @companyId and status = @expected",
                    new { status = decision.NextStatus, id = r.Id, companyId = s.CompanyId, expected = r.Status }, tx)
                : conn.ExecuteAsync(
                    "update public.requisitions set status = @status, stage = @stage, approved_total_cents = @approved, purchase_date = null, forecast_date = null, purchase_total_cents = null, updated_at = now() where id = @id and company_id = @companyId and status = @expected",
                    new { status = decision.NextStatus, stage = decision.NextStage, approved = decision.NextStatus == Status.AguardandoCompra ? r.EstimatedTotalCents : (long?)null, id = r.Id, companyId = s.CompanyId, expected = r.Status }, tx),
            (r, decision) => decision.NextStatus == Status.EmAprovacao ? $"{r.Label} reaberta: voltou para aprovação." : $"{r.Label} reaberta e aguardando compra.");

    // =====================================================================
    // Recebimento (quem tem "receber" na empresa da requisição)
    // =====================================================================

    private sealed class ReceiptLineRow { public Guid ReceiptId { get; set; } public Guid RequisitionItemId { get; set; } public long QuantityMilli { get; set; } }
    private sealed class ReceiptHead { public Guid Id { get; set; } public string Kind { get; set; } = ""; public Guid? ReversesId { get; set; } public DateTime CreatedAt { get; set; } }

    private static Decision ReceiverDecision(Loaded req, Session s, bool canReceive, LifecycleAction action) =>
        Lifecycle.Decide(State(req, sectorHasManager: true, anyReceived: true), new Actor(s.UserId, CanReceive: canReceive), action, new LifecycleContext(Dates.TodayIso(), req.Limits));

    private static Task<Guid> InsertReceiptAsync(IDbConnection conn, IDbTransaction tx, Guid requisitionId, Guid companyId, string kind, DateOnly receivedOn, Guid actorId, string? reason, Guid? reversesId) =>
        conn.ExecuteScalarAsync<Guid>(
            "insert into public.requisition_receipts (requisition_id, company_id, kind, received_on, actor_id, reason, reverses_id) values (@requisitionId, @companyId, @kind, @receivedOn, @actorId, @reason, @reversesId) returning id",
            new { requisitionId, companyId, kind, receivedOn, actorId, reason, reversesId }, tx);

    private static Task InsertLineAsync(IDbConnection conn, IDbTransaction tx, Guid receiptId, Guid itemId, Guid companyId, long quantity) =>
        conn.ExecuteAsync(
            "insert into public.requisition_receipt_lines (receipt_id, requisition_item_id, company_id, quantity_milli) values (@receiptId, @itemId, @companyId, @quantity)",
            new { receiptId, itemId, companyId, quantity }, tx);

    public async Task<ActionResult> RegisterReceiptAsync(Session s, Guid id, ReceiptRequest input)
    {
        await using var conn = await db.OpenConnectionAsync();
        var req = await LoadAsync(conn, s.CompanyId, id);
        if (req is null) return ActionResult.Fail("Requisição não encontrada.");
        var member = await queries.LoadMembershipAsync(conn, s.CompanyId, s.UserId, s.Role);
        var canReceive = member.CanReceiveIn(req.BusinessUnitId);
        var items = req.Items.Select(i => new ReceiptItem(i.Id, i.QuantityMilli, i.ReceivedMilli)).ToList();

        var quantities = (input.Quantities ?? []).ToDictionary(kv => kv.Key, kv => Clip(kv.Value, 30));
        var (receivedOn, entries, errors) = Receipt.Validate(
            new ReceiptInput(Clip(input.ReceivedOn, 10), quantities), req.Items.Select(i => (i.Id, i.Unit)).ToList(), Dates.TodayIso(), req.PurchaseDate);
        if (receivedOn is null) return ActionResult.Fail(errors.TryGetValue("form", out var form) ? form : "Confira os campos destacados.", errors);

        var applied = Receipt.ApplyEntries(items, entries);
        if (applied.Error is not null) return ActionResult.Fail(applied.Error);
        var next = Receipt.StatusFor(applied.Items!);
        var decision = ReceiverDecision(req, s, canReceive, new LifecycleAction.Receber(next));
        if (!decision.Ok) return ActionResult.Fail(decision.Error!);

        var code = req.Items.ToDictionary(i => i.Id, i => $"{i.ProductCode} ({i.Unit})");
        var lines = string.Join("; ", entries.Select(e => $"{code[e.ItemId]}: {Items.FormatQuantity(e.Quantity)}"));
        var over = string.Join(", ", applied.Over.Where(oid => entries.Any(e => e.ItemId == oid)).Select(oid => code[oid]));
        var message = $"{decision.Event} Chegada em {Dates.Br(receivedOn)}. {lines}.{(over.Length > 0 ? $" Acima do pedido: {over}." : "")}";

        return await InTransactionAsync(conn, async tx =>
        {
            var updated = await conn.ExecuteAsync(
                "update public.requisitions set status = @next, arrival_date = @arrival, updated_at = now() where id = @id and company_id = @companyId and status = @expected",
                new { next, arrival = next == Status.Concluida ? Dates.ToDate(receivedOn) : (DateOnly?)null, id, companyId = s.CompanyId, expected = req.Status }, tx);
            if (updated == 0) throw new ChangedException();
            var receiptId = await InsertReceiptAsync(conn, tx, id, s.CompanyId, Receipt.KindRecebimento, Dates.ToDate(receivedOn), s.UserId, null, null);
            foreach (var e in entries) await InsertLineAsync(conn, tx, receiptId, e.ItemId, s.CompanyId, e.Quantity);
            await AddEventAsync(conn, tx, s.CompanyId, id, s.UserId, req.Status, next, message);
            await RequisitionNotifier.NotifyAsync(conn, tx, Change(s, req, next, null));
        }, () => ActionResult.Success(id, next == Status.Concluida ? $"{req.Number ?? "Requisição"} concluída: tudo chegou." : "Recebimento registrado."));
    }

    // Desfazer último recebimento: nada é apagado, grava um estorno com motivo.
    public async Task<ActionResult> UndoLastReceiptAsync(Session s, Guid id, string? reasonRaw)
    {
        await using var conn = await db.OpenConnectionAsync();
        var req = await LoadAsync(conn, s.CompanyId, id);
        if (req is null) return ActionResult.Fail("Requisição não encontrada.");
        var member = await queries.LoadMembershipAsync(conn, s.CompanyId, s.UserId, s.Role);
        var canReceive = member.CanReceiveIn(req.BusinessUnitId);
        var reason = Clip(reasonRaw);

        var heads = await conn.QueryAsync<ReceiptHead>("select id, kind, reverses_id, created_at from public.requisition_receipts where requisition_id = @id and company_id = @companyId", new { id, companyId = s.CompanyId });
        var target = Receipt.LastUndoable(heads.Select(h => new ReceiptRecord(h.Id, h.Kind, h.ReversesId, RequisitionQueries.Utc(h.CreatedAt))));
        if (target is null) return ActionResult.Fail("Não há recebimento para desfazer.");
        var targetLines = (await conn.QueryAsync<ReceiptLineRow>(
            "select receipt_id, requisition_item_id, quantity_milli from public.requisition_receipt_lines where receipt_id = @receiptId and company_id = @companyId",
            new { receiptId = target.Id, companyId = s.CompanyId })).ToList();

        var back = targetLines.ToDictionary(l => l.RequisitionItemId, l => l.QuantityMilli);
        var next = Receipt.StatusFor(req.Items.Select(i => new ReceiptItem(i.Id, i.QuantityMilli, i.ReceivedMilli - back.GetValueOrDefault(i.Id))).ToList());
        var decision = ReceiverDecision(req, s, canReceive, new LifecycleAction.DesfazerRecebimento(reason, next));
        if (!decision.Ok) return FailDecision(decision, hasReason: true);

        var code = req.Items.ToDictionary(i => i.Id, i => $"{i.ProductCode} ({i.Unit})");
        var lines = string.Join("; ", targetLines.Select(l => $"{code.GetValueOrDefault(l.RequisitionItemId, "?")}: {Items.FormatQuantity(l.QuantityMilli)}"));

        return await InTransactionAsync(conn, async tx =>
        {
            var updated = await conn.ExecuteAsync(
                "update public.requisitions set status = @next, arrival_date = null, updated_at = now() where id = @id and company_id = @companyId and status = @expected",
                new { next, id, companyId = s.CompanyId, expected = req.Status }, tx);
            if (updated == 0) throw new ChangedException();
            var receiptId = await InsertReceiptAsync(conn, tx, id, s.CompanyId, Receipt.KindEstorno, Dates.ToDate(Dates.TodayIso()), s.UserId, reason, target.Id);
            foreach (var l in targetLines) await InsertLineAsync(conn, tx, receiptId, l.RequisitionItemId, s.CompanyId, -l.QuantityMilli);
            await AddEventAsync(conn, tx, s.CompanyId, id, s.UserId, req.Status, next, $"{decision.Event} Estornado: {lines}.", reason: reason);
            await RequisitionNotifier.NotifyAsync(conn, tx, Change(s, req, next, null));
        }, () => ActionResult.Success(id, "Último recebimento desfeito."));
    }
}
