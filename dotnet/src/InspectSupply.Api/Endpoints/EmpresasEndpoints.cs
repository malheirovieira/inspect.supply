using System.Data;
using Dapper;
using InspectSupply.Api.Infra;
using InspectSupply.Domain.Contracts;
using InspectSupply.Domain.Requisicoes;
using Npgsql;
using C = InspectSupply.Domain.Empresas.Cadastro;

namespace InspectSupply.Api.Endpoints;

// Botão da empresa na barra (decisões de 01/12/2026):
// - GET /empresas: as empresas do grupo que a pessoa acessa e a selecionada;
// - PUT /me/empresa: troca a empresa selecionada (filtra as listas de requisições);
// - POST /empresas, GET/PUT /empresas/{id} e /grupo: cadastrar empresa e dados da empresa
//   e do grupo, só para ADMIN.
// O grupo (companyId) vem SEMPRE da sessão; a empresa é conferida contra ele.
public static class EmpresasEndpoints
{
    private sealed class ResumoRow
    {
        public Guid Id { get; set; } public int? Code { get; set; } public string? LegalName { get; set; }
        public string Name { get; set; } = ""; public string Prefix { get; set; } = ""; public string? Cnpj { get; set; }
    }

    private sealed class DadosRow
    {
        public int? Code { get; set; } public string? LegalName { get; set; } public string Name { get; set; } = ""; public string Prefix { get; set; } = "";
        public string? Cnpj { get; set; } public string? StateRegistration { get; set; } public string? AddressZip { get; set; }
        public string? AddressStreet { get; set; } public string? AddressNumber { get; set; } public string? AddressDistrict { get; set; }
        public string? AddressCity { get; set; } public string? AddressState { get; set; } public string? ContactPhone { get; set; } public string? ContactEmail { get; set; }
    }

    private static bool Admin(Session s) => s.Role == Roles.Admin;

    // Empresas ativas do grupo que a pessoa acessa: ADMIN vê todas; os outros, as em que são
    // membros diretos ou ligadas a um setor de que participam. Ordem: código, depois nome.
    public static async Task<IReadOnlyList<EmpresaResumo>> AcessiveisAsync(IDbConnection conn, Session s)
    {
        var rows = await conn.QueryAsync<ResumoRow>(
            """
            select bu.id, bu.code, bu.legal_name, bu.name, bu.prefix, bu.cnpj
            from public.business_units bu
            where bu.company_id = @companyId and bu.active
              and (@admin
                   or exists (select 1 from public.business_unit_members m where m.business_unit_id = bu.id and m.user_id = @userId)
                   or exists (select 1 from public.department_business_units dbu
                              join public.department_members dm on dm.department_id = dbu.department_id and dm.company_id = dbu.company_id
                              where dbu.business_unit_id = bu.id and dm.user_id = @userId))
            order by bu.code nulls last, bu.name
            """, new { companyId = s.CompanyId, userId = s.UserId, admin = Admin(s) });
        return rows.Select(r => new EmpresaResumo(r.Id, r.Code, r.LegalName ?? "", r.Name, r.Prefix, r.Cnpj)).ToList();
    }

    // Empresa selecionada: a gravada no usuário, se ele ainda a acessa; senão a primeira.
    public static async Task<Guid?> SelecionadaAsync(IDbConnection conn, Session s, IReadOnlyList<EmpresaResumo>? acessiveis = null)
    {
        acessiveis ??= await AcessiveisAsync(conn, s);
        var gravada = await conn.ExecuteScalarAsync<Guid?>(
            "select selected_business_unit_id from public.users where id = @userId and company_id = @companyId",
            new { userId = s.UserId, companyId = s.CompanyId });
        return acessiveis.FirstOrDefault(e => e.Id == gravada)?.Id ?? acessiveis.FirstOrDefault()?.Id;
    }

    private static async Task<EmpresasResponse> RespostaAsync(IDbConnection conn, Session s)
    {
        var acessiveis = await AcessiveisAsync(conn, s);
        return new EmpresasResponse(s.CompanyName, await SelecionadaAsync(conn, s, acessiveis), acessiveis, Admin(s));
    }

    // Código, sigla e nome fantasia não se repetem dentro do grupo (id: a própria empresa, na edição).
    private static async Task<Dictionary<string, string>> RepetidosAsync(IDbConnection conn, Guid companyId, EmpresaDados d, Guid id)
    {
        var erros = new Dictionary<string, string>();
        async Task<bool> Existe(string condicao, object valor) => await conn.ExecuteScalarAsync<bool>(
            $"select exists (select 1 from public.business_units where company_id = @companyId and {condicao} and id <> @id)",
            new { companyId, valor, id });
        if (await Existe("code = @valor", d.Codigo!)) erros["codigo"] = "Outra empresa do grupo já usa este código.";
        if (await Existe("prefix = @valor", d.Sigla)) erros["sigla"] = "Outra empresa do grupo já usa esta sigla.";
        if (await Existe("lower(name) = lower(@valor)", d.NomeFantasia)) erros["nomeFantasia"] = "Outra empresa do grupo já usa este nome fantasia.";
        return erros;
    }

    public static void MapEmpresas(this WebApplication app)
    {
        // Cadastrar empresa no grupo (só ADMIN). Entra ativa; as alçadas começam em zero.
        app.MapPost("/empresas", async (EmpresaDados input, HttpContext http, NpgsqlDataSource db, CancellationToken ct) =>
        {
            var s = http.GetSession();
            if (!Admin(s)) return Results.Ok(ActionResult.Fail("Só administradores cadastram empresas."));
            var lido = C.ValidarEmpresa(input);
            if (!lido.Ok) return Results.Ok(ActionResult.Fail("Confira os campos destacados.", lido.Erros));
            var d = lido.Valor!;

            await using var conn = await db.OpenConnectionAsync(ct);
            var erros = await RepetidosAsync(conn, s.CompanyId, d, Guid.Empty);
            if (erros.Count > 0) return Results.Ok(ActionResult.Fail("Confira os campos destacados.", erros));
            try
            {
                var id = await conn.ExecuteScalarAsync<Guid>(
                    """
                    insert into public.business_units
                      (company_id, code, legal_name, name, prefix, cnpj, state_registration, address_zip, address_street, address_number,
                       address_district, address_city, address_state, contact_phone, contact_email)
                    values
                      (@companyId, @Codigo, @RazaoSocial, @NomeFantasia, @Sigla, @Cnpj, @InscricaoEstadual, @Cep, @Rua, @Numero,
                       @Bairro, @Cidade, @Uf, @Telefone, @Email)
                    returning id
                    """,
                    new
                    {
                        companyId = s.CompanyId, d.Codigo, d.RazaoSocial, d.NomeFantasia, d.Sigla, d.Cnpj, d.InscricaoEstadual,
                        d.Endereco.Cep, d.Endereco.Rua, d.Endereco.Numero, d.Endereco.Bairro, d.Endereco.Cidade, d.Endereco.Uf,
                        d.Telefone, d.Email,
                    });
                return Results.Ok(ActionResult.Success(id, "Empresa cadastrada."));
            }
            catch (PostgresException ex) when (ex.SqlState == PostgresErrorCodes.UniqueViolation)
            {
                return Results.Ok(ActionResult.Fail("Já existe outra empresa do grupo com este nome, código ou sigla."));
            }
        }).RequireSupplySession();

        app.MapGet("/empresas", async (HttpContext http, NpgsqlDataSource db, CancellationToken ct) =>
        {
            await using var conn = await db.OpenConnectionAsync(ct);
            return Results.Ok(await RespostaAsync(conn, http.GetSession()));
        }).RequireSupplySession();

        app.MapPut("/me/empresa", async (SelecionarEmpresaRequest input, HttpContext http, NpgsqlDataSource db, CancellationToken ct) =>
        {
            var s = http.GetSession();
            await using var conn = await db.OpenConnectionAsync(ct);
            if ((await AcessiveisAsync(conn, s)).All(e => e.Id != input.EmpresaId))
                return Results.Ok(ActionResult.Fail("Você não tem acesso a esta empresa."));
            await conn.ExecuteAsync(
                "update public.users set selected_business_unit_id = @empresa, updated_at = now() where id = @userId and company_id = @companyId",
                new { empresa = input.EmpresaId, userId = s.UserId, companyId = s.CompanyId });
            return Results.Ok(ActionResult.Success(input.EmpresaId, "Empresa selecionada."));
        }).RequireSupplySession();

        app.MapGet("/empresas/{id:guid}", async (Guid id, HttpContext http, NpgsqlDataSource db, CancellationToken ct) =>
        {
            var s = http.GetSession();
            if (!Admin(s)) return Results.Forbid();
            await using var conn = await db.OpenConnectionAsync(ct);
            var r = await conn.QuerySingleOrDefaultAsync<DadosRow>(
                """
                select code, legal_name, name, prefix, cnpj, state_registration, address_zip, address_street, address_number,
                       address_district, address_city, address_state, contact_phone, contact_email
                from public.business_units where id = @id and company_id = @companyId
                """, new { id, companyId = s.CompanyId });
            return r is null ? Results.NotFound() : Results.Ok(new EmpresaDados(
                r.Code, r.LegalName ?? "", r.Name, r.Prefix, r.Cnpj, r.StateRegistration,
                new EnderecoDados(r.AddressZip, r.AddressStreet, r.AddressNumber, r.AddressDistrict, r.AddressCity, r.AddressState),
                r.ContactPhone, r.ContactEmail));
        }).RequireSupplySession();

        app.MapPut("/empresas/{id:guid}", async (Guid id, EmpresaDados input, HttpContext http, NpgsqlDataSource db, CancellationToken ct) =>
        {
            var s = http.GetSession();
            if (!Admin(s)) return Results.Ok(ActionResult.Fail("Só administradores alteram os dados da empresa."));
            var lido = C.ValidarEmpresa(input);
            if (!lido.Ok) return Results.Ok(ActionResult.Fail("Confira os campos destacados.", lido.Erros));
            var d = lido.Valor!;

            await using var conn = await db.OpenConnectionAsync(ct);
            var existe = await conn.ExecuteScalarAsync<bool>(
                "select exists (select 1 from public.business_units where id = @id and company_id = @companyId)", new { id, companyId = s.CompanyId });
            if (!existe) return Results.NotFound();

            var erros = await RepetidosAsync(conn, s.CompanyId, d, id);
            if (erros.Count > 0) return Results.Ok(ActionResult.Fail("Confira os campos destacados.", erros));

            try
            {
                await conn.ExecuteAsync(
                    """
                    update public.business_units set
                      code = @Codigo, legal_name = @RazaoSocial, name = @NomeFantasia, prefix = @Sigla, cnpj = @Cnpj,
                      state_registration = @InscricaoEstadual, address_zip = @Cep, address_street = @Rua, address_number = @Numero,
                      address_district = @Bairro, address_city = @Cidade, address_state = @Uf,
                      contact_phone = @Telefone, contact_email = @Email, updated_at = now()
                    where id = @id and company_id = @companyId
                    """,
                    new
                    {
                        d.Codigo, d.RazaoSocial, d.NomeFantasia, d.Sigla, d.Cnpj, d.InscricaoEstadual,
                        d.Endereco.Cep, d.Endereco.Rua, d.Endereco.Numero, d.Endereco.Bairro, d.Endereco.Cidade, d.Endereco.Uf,
                        d.Telefone, d.Email, id, companyId = s.CompanyId,
                    });
            }
            catch (PostgresException ex) when (ex.SqlState == PostgresErrorCodes.UniqueViolation)
            {
                return Results.Ok(ActionResult.Fail("Já existe outra empresa do grupo com este nome, código ou sigla."));
            }
            return Results.Ok(ActionResult.Success(id, "Dados da empresa salvos."));
        }).RequireSupplySession();

        app.MapGet("/grupo", async (HttpContext http, NpgsqlDataSource db, CancellationToken ct) =>
        {
            var s = http.GetSession();
            if (!Admin(s)) return Results.Forbid();
            await using var conn = await db.OpenConnectionAsync(ct);
            var r = await conn.QuerySingleAsync<DadosRow>(
                """
                select name, legal_name, cnpj, state_registration, address_zip, address_street, address_number,
                       address_district, address_city, address_state, contact_phone, contact_email
                from public.companies where id = @companyId
                """, new { companyId = s.CompanyId });
            return Results.Ok(new GrupoDados(
                r.Name, r.LegalName, r.Cnpj, r.StateRegistration,
                new EnderecoDados(r.AddressZip, r.AddressStreet, r.AddressNumber, r.AddressDistrict, r.AddressCity, r.AddressState),
                C.Digitos(r.ContactPhone), r.ContactEmail));
        }).RequireSupplySession();

        app.MapPut("/grupo", async (GrupoDados input, HttpContext http, NpgsqlDataSource db, CancellationToken ct) =>
        {
            var s = http.GetSession();
            if (!Admin(s)) return Results.Ok(ActionResult.Fail("Só administradores alteram os dados do grupo."));
            var lido = C.ValidarGrupo(input);
            if (!lido.Ok) return Results.Ok(ActionResult.Fail("Confira os campos destacados.", lido.Erros));
            var d = lido.Valor!;
            await using var conn = await db.OpenConnectionAsync(ct);
            await conn.ExecuteAsync(
                """
                update public.companies set
                  name = @Nome, legal_name = @RazaoSocial, cnpj = @Cnpj, state_registration = @InscricaoEstadual,
                  address_zip = @Cep, address_street = @Rua, address_number = @Numero, address_district = @Bairro,
                  address_city = @Cidade, address_state = @Uf, contact_phone = @Telefone, contact_email = @Email, updated_at = now()
                where id = @companyId
                """,
                new
                {
                    d.Nome, d.RazaoSocial, d.Cnpj, d.InscricaoEstadual,
                    d.Endereco.Cep, d.Endereco.Rua, d.Endereco.Numero, d.Endereco.Bairro, d.Endereco.Cidade, d.Endereco.Uf,
                    d.Telefone, d.Email, companyId = s.CompanyId,
                });
            return Results.Ok(ActionResult.Success(s.CompanyId, "Dados do grupo salvos."));
        }).RequireSupplySession();
    }
}
