using System.Data;
using Dapper;
using InspectSupply.Api.Infra;
using InspectSupply.Domain.Contracts;
using InspectSupply.Domain.Requisicoes;
using Npgsql;
using S = InspectSupply.Domain.Setores.Setores;

namespace InspectSupply.Api.Endpoints;

// Cadastros › Setores (pedido de 07/12/2026), só para ADMIN. Antes, só na versão web
// (Parametrização › Setores e permissões):
// - GET /setores: a lista do grupo (busca pelo nome);
// - GET /setores/opcoes e /setores/{id}: a ficha com as empresas do grupo e as pessoas;
// - POST /setores e PUT /setores/{id}: nome, ativo, empresas em que o setor existe e quem
//   cria, vê o setor e é gestor nele.
// O grupo vem SEMPRE da sessão; empresas e pessoas são conferidas contra ele. Setor, empresas
// e pessoas gravam na mesma transação.
public static class SetoresEndpoints
{
    private const string SoAdmin = "Só administradores cadastram setores.";
    private const string NomeRepetido = "Já existe um setor com este nome.";

    private sealed class LinhaRow
    {
        public Guid Id { get; set; } public string Name { get; set; } = ""; public bool Active { get; set; }
        public string? Units { get; set; } public int People { get; set; } public string? Managers { get; set; }
    }

    private sealed class SetorRow { public string Name { get; set; } = ""; public bool Active { get; set; } }
    private sealed class EmpresaRow { public Guid Id { get; set; } public int? Code { get; set; } public string Name { get; set; } = ""; public string Prefix { get; set; } = ""; public bool Active { get; set; } }
    private sealed class PessoaRow { public Guid Id { get; set; } public string Name { get; set; } = ""; public string Email { get; set; } = ""; public string Role { get; set; } = ""; public bool Active { get; set; } }
    private sealed class MembroRow { public Guid UserId { get; set; } public bool CanCreate { get; set; } public bool CanViewSector { get; set; } public bool IsManager { get; set; } }

    private static bool Admin(Session s) => s.Role == Roles.Admin;

    // Empresas do grupo (ativas primeiro) e as pessoas: as ativas e, num setor já gravado,
    // também as desativadas que ainda estão nele (para não sumirem ao salvar).
    private static async Task<(IReadOnlyList<OpcaoEmpresa>, IReadOnlyList<OpcaoPessoa>)> OpcoesAsync(IDbConnection conn, Guid companyId, Guid? setorId)
    {
        var empresas = await conn.QueryAsync<EmpresaRow>(
            """
            select id, code, name, prefix, active from public.business_units
            where company_id = @companyId order by active desc, code nulls last, name
            """, new { companyId });
        var pessoas = await conn.QueryAsync<PessoaRow>(
            """
            select u.id, u.name, u.email, u.role, u.active from public.users u
            where u.company_id = @companyId
              and (u.active or exists (select 1 from public.department_members m
                                       where m.user_id = u.id and m.company_id = u.company_id and m.department_id = @setorId))
            order by u.active desc, lower(u.name)
            """, new { companyId, setorId });
        return (
            empresas.Select(e => new OpcaoEmpresa(e.Id, e.Code, e.Name, e.Prefix, e.Active)).ToList(),
            pessoas.Select(p => new OpcaoPessoa(p.Id, p.Name, p.Email, p.Role, p.Active)).ToList());
    }

    // Empresas e pessoas marcadas precisam ser deste grupo.
    private static async Task<bool> DoGrupoAsync(IDbConnection conn, Guid companyId, SetorDados d)
    {
        var empresas = d.Empresas.ToArray();
        var pessoas = d.Pessoas.Select(p => p.UsuarioId).ToArray();
        var achadas = await conn.ExecuteScalarAsync<int>(
            "select count(*)::int from public.business_units where company_id = @companyId and id = any(@empresas)", new { companyId, empresas });
        var achados = pessoas.Length == 0 ? 0 : await conn.ExecuteScalarAsync<int>(
            "select count(*)::int from public.users where company_id = @companyId and id = any(@pessoas)", new { companyId, pessoas });
        return achadas == empresas.Length && achados == pessoas.Length;
    }

    private static Task<bool> NomeEmUsoAsync(IDbConnection conn, Guid companyId, string nome, Guid? id) =>
        conn.ExecuteScalarAsync<bool>(
            "select exists (select 1 from public.departments where company_id = @companyId and lower(name) = lower(@nome) and id <> coalesce(@id, '00000000-0000-0000-0000-000000000000'::uuid))",
            new { companyId, nome, id });

    // Troca as empresas e as pessoas do setor pelas da ficha (dentro da transação de quem chama).
    private static async Task GravarLigacoesAsync(IDbConnection conn, IDbTransaction tx, Guid companyId, Guid setorId, SetorDados d)
    {
        await conn.ExecuteAsync("delete from public.department_business_units where department_id = @setorId and company_id = @companyId", new { setorId, companyId }, tx);
        await conn.ExecuteAsync(
            "insert into public.department_business_units (department_id, business_unit_id, company_id) values (@setorId, @empresa, @companyId)",
            d.Empresas.Select(empresa => new { setorId, empresa, companyId }), tx);
        await conn.ExecuteAsync("delete from public.department_members where department_id = @setorId and company_id = @companyId", new { setorId, companyId }, tx);
        if (d.Pessoas.Count > 0)
            await conn.ExecuteAsync(
                """
                insert into public.department_members (department_id, user_id, company_id, can_create, can_view_sector, is_manager)
                values (@setorId, @UsuarioId, @companyId, @Criar, @VerSetor, @Gestor)
                """, d.Pessoas.Select(p => new { setorId, p.UsuarioId, companyId, p.Criar, p.VerSetor, p.Gestor }), tx);
    }

    private static SetorSalvo Erro(string campo, string mensagem) =>
        new(false, Message: "Confira os campos destacados.", Errors: new Dictionary<string, string> { [campo] = mensagem });

    // Cadastrar (id null) ou alterar. Valida, confere o grupo e o nome, e grava tudo numa transação.
    private static async Task<SetorSalvo> SalvarAsync(Guid? id, SetorDados input, Session s, NpgsqlDataSource db, CancellationToken ct)
    {
        if (!Admin(s)) return new SetorSalvo(false, Message: SoAdmin);
        var lido = S.Validar(input);
        if (!lido.Ok) return new SetorSalvo(false, Message: "Confira os campos destacados.", Errors: lido.Erros);
        var d = lido.Valor!;

        await using var conn = await db.OpenConnectionAsync(ct);
        if (!await DoGrupoAsync(conn, s.CompanyId, d))
            return new SetorSalvo(false, Message: "Há empresas ou pessoas que não são deste grupo. Feche a janela e abra de novo.");
        if (await NomeEmUsoAsync(conn, s.CompanyId, d.Nome, id)) return Erro("nome", NomeRepetido);

        try
        {
            await using var tx = await conn.BeginTransactionAsync(ct);
            Guid setorId;
            if (id is { } atual)
            {
                var gravou = await conn.ExecuteAsync(
                    "update public.departments set name = @Nome, active = @Ativo, updated_at = now() where id = @atual and company_id = @companyId",
                    new { d.Nome, d.Ativo, atual, companyId = s.CompanyId }, tx);
                if (gravou == 0) { await tx.RollbackAsync(ct); return new SetorSalvo(false, Message: "Setor não encontrado."); }
                setorId = atual;
            }
            else
            {
                setorId = await conn.ExecuteScalarAsync<Guid>(
                    "insert into public.departments (company_id, name, active) values (@companyId, @Nome, @Ativo) returning id",
                    new { companyId = s.CompanyId, d.Nome, d.Ativo }, tx);
            }
            await GravarLigacoesAsync(conn, tx, s.CompanyId, setorId, d);
            await tx.CommitAsync(ct);
            return new SetorSalvo(true, setorId, id is null ? "Setor cadastrado." : "Setor salvo.");
        }
        catch (PostgresException ex) when (ex.SqlState == PostgresErrorCodes.UniqueViolation)
        {
            return Erro("nome", NomeRepetido);
        }
        catch (Exception ex) when (ex is NpgsqlException or InvalidOperationException)
        {
            return new SetorSalvo(false, Message: "Não foi possível salvar. Tente novamente.");
        }
    }

    public static void MapSetores(this WebApplication app)
    {
        app.MapGet("/setores", async (string? q, HttpContext http, NpgsqlDataSource db, CancellationToken ct) =>
        {
            var s = http.GetSession();
            if (!Admin(s)) return Results.Forbid();
            var termo = (q ?? "").Trim();
            await using var conn = await db.OpenConnectionAsync(ct);
            var rows = await conn.QueryAsync<LinhaRow>(
                """
                select d.id, d.name, d.active,
                       (select string_agg(bu.prefix, ', ' order by bu.prefix)
                        from public.department_business_units dbu join public.business_units bu on bu.id = dbu.business_unit_id
                        where dbu.department_id = d.id and dbu.company_id = d.company_id) as units,
                       (select count(*)::int from public.department_members m
                        where m.department_id = d.id and m.company_id = d.company_id) as people,
                       (select string_agg(u.name, ', ' order by lower(u.name))
                        from public.department_members m join public.users u on u.id = m.user_id
                        where m.department_id = d.id and m.company_id = d.company_id and m.is_manager) as managers
                from public.departments d
                where d.company_id = @companyId and (@termo = '' or d.name ilike @like)
                order by d.active desc, lower(d.name)
                limit 500
                """,
                new { companyId = s.CompanyId, termo, like = $"%{termo.Replace("\\", "\\\\").Replace("%", "\\%").Replace("_", "\\_")}%" });
            return Results.Ok(rows.Select(r => new SetorLinha(r.Id, r.Name, r.Units ?? "", r.Active, r.People, r.Managers ?? "")).ToList());
        }).RequireSupplySession();

        app.MapGet("/setores/opcoes", async (HttpContext http, NpgsqlDataSource db, CancellationToken ct) =>
        {
            var s = http.GetSession();
            if (!Admin(s)) return Results.Forbid();
            await using var conn = await db.OpenConnectionAsync(ct);
            var (empresas, pessoas) = await OpcoesAsync(conn, s.CompanyId, null);
            return Results.Ok(new SetorFicha(null, null, empresas, pessoas));
        }).RequireSupplySession();

        app.MapGet("/setores/{id:guid}", async (Guid id, HttpContext http, NpgsqlDataSource db, CancellationToken ct) =>
        {
            var s = http.GetSession();
            if (!Admin(s)) return Results.Forbid();
            await using var conn = await db.OpenConnectionAsync(ct);
            var setor = await conn.QuerySingleOrDefaultAsync<SetorRow>(
                "select name, active from public.departments where id = @id and company_id = @companyId", new { id, companyId = s.CompanyId });
            if (setor is null) return Results.NotFound();
            var empresasDele = await conn.QueryAsync<Guid>(
                "select business_unit_id from public.department_business_units where department_id = @id and company_id = @companyId",
                new { id, companyId = s.CompanyId });
            var membros = await conn.QueryAsync<MembroRow>(
                "select user_id, can_create, can_view_sector, is_manager from public.department_members where department_id = @id and company_id = @companyId",
                new { id, companyId = s.CompanyId });
            var (empresas, pessoas) = await OpcoesAsync(conn, s.CompanyId, id);
            var dados = new SetorDados(setor.Name, setor.Active, empresasDele.ToList(),
                membros.Select(m => new MembroSetor(m.UserId, m.CanCreate, m.CanViewSector, m.IsManager)).ToList());
            return Results.Ok(new SetorFicha(id, dados, empresas, pessoas));
        }).RequireSupplySession();

        app.MapPost("/setores", async (SetorDados input, HttpContext http, NpgsqlDataSource db, CancellationToken ct) =>
            Results.Ok(await SalvarAsync(null, input, http.GetSession(), db, ct))).RequireSupplySession();

        app.MapPut("/setores/{id:guid}", async (Guid id, SetorDados input, HttpContext http, NpgsqlDataSource db, CancellationToken ct) =>
            Results.Ok(await SalvarAsync(id, input, http.GetSession(), db, ct))).RequireSupplySession();
    }
}
