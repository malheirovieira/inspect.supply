using System.Data;
using System.Security.Cryptography;
using Dapper;
using InspectSupply.Api.Infra;
using InspectSupply.Domain.Contracts;
using InspectSupply.Domain.Requisicoes;
using Npgsql;
using InspectSupply.Domain.Permissoes;
using U = InspectSupply.Domain.Usuarios.Usuarios;

namespace InspectSupply.Api.Endpoints;

// Cadastros › Usuários (pedido de 03/12/2026), só para ADMIN:
// - GET /usuarios: a lista do grupo (busca por nome ou e-mail);
// - GET /usuarios/opcoes e /usuarios/{id}: a ficha com todas as empresas e setores do grupo;
// - POST /usuarios: cria o login no Supabase Auth com senha temporária (devolvida UMA vez)
//   e o cadastro com as permissões; troca de senha obrigatória no primeiro acesso;
// - PUT /usuarios/{id}: nome, papel, ativo (bloqueia/libera o login) e as permissões;
// - POST /usuarios/{id}/senha: gera nova senha temporária;
// - PUT /usuarios/{id}/senha: define a senha digitada pelo administrador (pode pedir troca);
// - telas e ações: a ficha manda as marcadas; grava-se só o que difere do grupo (user_permissions).
// O grupo vem SEMPRE da sessão; pessoa, empresas e setores são conferidos contra ele.
// Usuário e permissões gravam na mesma transação.
public static class UsuariosEndpoints
{
    private const string SoAdmin = "Só administradores cadastram usuários.";

    private sealed class LinhaRow
    {
        public Guid Id { get; set; } public string Name { get; set; } = ""; public string Email { get; set; } = ""; public string Role { get; set; } = "";
        public bool Active { get; set; } public bool MustChangePassword { get; set; } public DateTime? LastAccessAt { get; set; }
        public int Units { get; set; } public int Departments { get; set; } public int Adjustments { get; set; }
    }

    private sealed class AlvoRow
    {
        public Guid Id { get; set; } public string Name { get; set; } = ""; public string Email { get; set; } = ""; public string Role { get; set; } = "";
        public bool Active { get; set; } public DateTime? LastAccessAt { get; set; }
    }

    private sealed class EmpresaRow { public Guid Id { get; set; } public int? Code { get; set; } public string Name { get; set; } = ""; public string Prefix { get; set; } = ""; public bool Active { get; set; } }
    private sealed class SetorRow { public Guid Id { get; set; } public string Name { get; set; } = ""; public string? Units { get; set; } public bool Active { get; set; } }
    private sealed class UnitMemberRow { public Guid BusinessUnitId { get; set; } public bool CanRequest { get; set; } public bool CanBuy { get; set; } public bool CanReceive { get; set; } public bool IsDirector { get; set; } }
    private sealed class DeptMemberRow { public Guid DepartmentId { get; set; } public bool CanCreate { get; set; } public bool CanViewSector { get; set; } public bool IsManager { get; set; } }

    private static bool Admin(Session s) => s.Role == Roles.Admin;
    private static DateTimeOffset? Utc(DateTime? d) => d is { } v ? new DateTimeOffset(DateTime.SpecifyKind(v, DateTimeKind.Utc)) : null;
    private static string NovaSenha() => U.SenhaTemporaria(RandomNumberGenerator.GetBytes(12));

    // Todas as empresas e setores do grupo (ativos primeiro), para marcar as permissões.
    private static async Task<(IReadOnlyList<OpcaoEmpresa>, IReadOnlyList<OpcaoSetor>)> OpcoesAsync(IDbConnection conn, Guid companyId)
    {
        var empresas = await conn.QueryAsync<EmpresaRow>(
            """
            select id, code, name, prefix, active from public.business_units
            where company_id = @companyId order by active desc, code nulls last, name
            """, new { companyId });
        var setores = await conn.QueryAsync<SetorRow>(
            """
            select d.id, d.name, d.active,
                   (select string_agg(bu.prefix, ', ' order by bu.prefix)
                    from public.department_business_units dbu join public.business_units bu on bu.id = dbu.business_unit_id
                    where dbu.department_id = d.id and dbu.company_id = d.company_id) as units
            from public.departments d
            where d.company_id = @companyId order by d.active desc, lower(d.name)
            """, new { companyId });
        return (
            empresas.Select(e => new OpcaoEmpresa(e.Id, e.Code, e.Name, e.Prefix, e.Active)).ToList(),
            setores.Select(d => new OpcaoSetor(d.Id, d.Name, d.Units ?? "", d.Active)).ToList());
    }

    // Empresas e setores marcados precisam ser deste grupo.
    private static async Task<bool> DoGrupoAsync(IDbConnection conn, Guid companyId, UsuarioDados d, IDbTransaction? tx = null)
    {
        var empresas = d.Empresas.Select(e => e.EmpresaId).ToArray();
        var setores = d.Setores.Select(e => e.SetorId).ToArray();
        var achadas = empresas.Length == 0 ? 0 : await conn.ExecuteScalarAsync<int>(
            "select count(*)::int from public.business_units where company_id = @companyId and id = any(@empresas)", new { companyId, empresas }, tx);
        var achados = setores.Length == 0 ? 0 : await conn.ExecuteScalarAsync<int>(
            "select count(*)::int from public.departments where company_id = @companyId and id = any(@setores)", new { companyId, setores }, tx);
        return achadas == empresas.Length && achados == setores.Length;
    }

    // Troca as permissões da pessoa pelas da ficha (dentro da transação de quem chama).
    private static async Task GravarPermissoesAsync(IDbConnection conn, IDbTransaction tx, Guid companyId, Guid userId, UsuarioDados d)
    {
        await conn.ExecuteAsync("delete from public.business_unit_members where user_id = @userId and company_id = @companyId", new { userId, companyId }, tx);
        await conn.ExecuteAsync("delete from public.department_members where user_id = @userId and company_id = @companyId", new { userId, companyId }, tx);
        if (d.Empresas.Count > 0)
            await conn.ExecuteAsync(
                """
                insert into public.business_unit_members (business_unit_id, user_id, company_id, can_request, can_buy, can_receive, is_director)
                values (@EmpresaId, @userId, @companyId, @Pedir, @Comprar, @Receber, @Diretoria)
                """, d.Empresas.Select(e => new { e.EmpresaId, userId, companyId, e.Pedir, e.Comprar, e.Receber, e.Diretoria }), tx);
        if (d.Setores.Count > 0)
            await conn.ExecuteAsync(
                """
                insert into public.department_members (department_id, user_id, company_id, can_create, can_view_sector, is_manager)
                values (@SetorId, @userId, @companyId, @Criar, @VerSetor, @Gestor)
                """, d.Setores.Select(s => new { s.SetorId, userId, companyId, s.Criar, s.VerSetor, s.Gestor }), tx);
    }

    // Troca as exceções de tela da pessoa (dentro da transação). Sem a tabela (migration 0008
    // ainda não aplicada), só passa se não houver exceção a gravar.
    private static async Task GravarTelasAsync(IDbConnection conn, IDbTransaction tx, Guid companyId, Guid userId, Guid autor,
        IReadOnlyList<PermissaoExcecao> excecoes, bool tabela)
    {
        if (!tabela) return;
        await conn.ExecuteAsync("delete from public.user_permissions where user_id = @userId and company_id = @companyId", new { userId, companyId }, tx);
        if (excecoes.Count > 0)
            await conn.ExecuteAsync(
                """
                insert into public.user_permissions (user_id, company_id, screen, action, allowed, updated_by)
                values (@userId, @companyId, @Tela, @Acao, @Permitido, @autor)
                """, excecoes.Select(e => new { userId, companyId, e.Tela, e.Acao, e.Permitido, autor }), tx);
    }

    private const string SemTabela = "As permissões por tela ainda não estão ativas no banco (migration 0008). Aplique a migration ou deixe as telas no padrão do grupo.";

    private static Task<AlvoRow?> AlvoAsync(IDbConnection conn, Guid companyId, Guid id, IDbTransaction? tx = null) =>
        conn.QuerySingleOrDefaultAsync<AlvoRow>(
            "select id, name, email, role, active, last_access_at from public.users where id = @id and company_id = @companyId",
            new { id, companyId }, tx);

    public static void MapUsuarios(this WebApplication app)
    {
        app.MapGet("/usuarios", async (string? q, HttpContext http, NpgsqlDataSource db, CancellationToken ct) =>
        {
            var s = http.GetSession();
            if (!Admin(s)) return Results.Forbid();
            var termo = (q ?? "").Trim();
            await using var conn = await db.OpenConnectionAsync(ct);
            var ajustes = await PermissoesUsuario.TabelaExisteAsync(conn)
                ? "(select count(*)::int from public.user_permissions p where p.user_id = u.id and p.company_id = u.company_id)"
                : "0";
            var rows = await conn.QueryAsync<LinhaRow>(
                $"""
                select u.id, u.name, u.email, u.role, u.active, u.must_change_password, u.last_access_at,
                       (select count(*)::int from public.business_unit_members m where m.user_id = u.id and m.company_id = u.company_id) as units,
                       (select count(*)::int from public.department_members m where m.user_id = u.id and m.company_id = u.company_id) as departments,
                       {ajustes} as adjustments
                from public.users u
                where u.company_id = @companyId
                  and (@termo = '' or u.name ilike @like or u.email ilike @like or coalesce(u.display_name, '') ilike @like)
                order by u.active desc, lower(u.name)
                limit 500
                """,
                new { companyId = s.CompanyId, termo, like = $"%{termo.Replace("\\", "\\\\").Replace("%", "\\%").Replace("_", "\\_")}%" });
            return Results.Ok(rows.Select(r => new UsuarioLinha(
                r.Id, r.Name, r.Email, r.Role, r.Active, r.MustChangePassword, Utc(r.LastAccessAt), r.Units, r.Departments,
                r.Role == Roles.Admin ? 0 : r.Adjustments)).ToList());
        }).RequireSupplySession();

        app.MapGet("/usuarios/opcoes", async (HttpContext http, NpgsqlDataSource db, CancellationToken ct) =>
        {
            var s = http.GetSession();
            if (!Admin(s)) return Results.Forbid();
            await using var conn = await db.OpenConnectionAsync(ct);
            var (empresas, setores) = await OpcoesAsync(conn, s.CompanyId);
            return Results.Ok(new UsuarioFicha(null, null, empresas, setores, false, null));
        }).RequireSupplySession();

        app.MapGet("/usuarios/{id:guid}", async (Guid id, HttpContext http, NpgsqlDataSource db, CancellationToken ct) =>
        {
            var s = http.GetSession();
            if (!Admin(s)) return Results.Forbid();
            await using var conn = await db.OpenConnectionAsync(ct);
            var alvo = await AlvoAsync(conn, s.CompanyId, id);
            if (alvo is null) return Results.NotFound();
            var unidades = await conn.QueryAsync<UnitMemberRow>(
                "select business_unit_id, can_request, can_buy, can_receive, is_director from public.business_unit_members where user_id = @id and company_id = @companyId",
                new { id, companyId = s.CompanyId });
            var setoresDele = await conn.QueryAsync<DeptMemberRow>(
                "select department_id, can_create, can_view_sector, is_manager from public.department_members where user_id = @id and company_id = @companyId",
                new { id, companyId = s.CompanyId });
            var (empresas, setores) = await OpcoesAsync(conn, s.CompanyId);
            var telas = Permissoes.Efetivas(alvo.Role, await PermissoesUsuario.ExcecoesAsync(conn, s.CompanyId, id));
            var dados = new UsuarioDados(alvo.Name, alvo.Email, alvo.Role, alvo.Active,
                unidades.Select(u => new PermissaoEmpresa(u.BusinessUnitId, u.CanRequest, u.CanBuy, u.CanReceive, u.IsDirector)).ToList(),
                setoresDele.Select(d => new PermissaoSetor(d.DepartmentId, d.CanCreate, d.CanViewSector, d.IsManager)).ToList(),
                telas.Order().ToList());
            return Results.Ok(new UsuarioFicha(id, dados, empresas, setores, id == s.UserId, Utc(alvo.LastAccessAt)));
        }).RequireSupplySession();

        // Cadastrar: login no Auth (senha temporária) + cadastro e permissões numa transação.
        // Se o banco falhar, o login criado é apagado: nada fica pela metade.
        app.MapPost("/usuarios", async (UsuarioDados input, HttpContext http, NpgsqlDataSource db, SupabaseAuth auth, CancellationToken ct) =>
        {
            var s = http.GetSession();
            if (!Admin(s)) return Results.Ok(new UsuarioSalvo(false, Message: SoAdmin));
            var lido = U.Validar(input with { Ativo = true });
            if (!lido.Ok) return Results.Ok(new UsuarioSalvo(false, Message: "Confira os campos destacados.", Errors: lido.Erros));
            var d = lido.Valor!;

            await using var conn = await db.OpenConnectionAsync(ct);
            if (!await DoGrupoAsync(conn, s.CompanyId, d))
                return Results.Ok(new UsuarioSalvo(false, Message: "Há empresas ou setores que não são deste grupo. Feche a janela e abra de novo."));
            var existe = await conn.ExecuteScalarAsync<bool>(
                "select exists (select 1 from public.users where company_id = @companyId and lower(email) = @Email)", new { companyId = s.CompanyId, d.Email });
            if (existe)
                return Results.Ok(new UsuarioSalvo(false, Message: "Confira os campos destacados.",
                    Errors: new Dictionary<string, string> { ["email"] = "Esta pessoa já está cadastrada." }));

            var excecoes = Permissoes.Excecoes(d.Papel, d.Telas);
            var tabela = await PermissoesUsuario.TabelaExisteAsync(conn);
            if (!tabela && excecoes.Count > 0) return Results.Ok(new UsuarioSalvo(false, Message: SemTabela));

            var senha = NovaSenha();
            var login = await auth.CreateUserAsync(d.Email, senha, d.Nome, ct);
            if (login.Id is not { } userId)
                return Results.Ok(login.EmailEmUso
                    ? new UsuarioSalvo(false, Message: "Confira os campos destacados.",
                        Errors: new Dictionary<string, string> { ["email"] = "Este e-mail já tem acesso ao SUPPLY em outra conta." })
                    : new UsuarioSalvo(false, Message: "Não foi possível criar o acesso. Tente novamente."));

            try
            {
                await using var tx = await conn.BeginTransactionAsync(ct);
                await conn.ExecuteAsync(
                    """
                    insert into public.users (id, company_id, name, email, role, active, must_change_password)
                    values (@userId, @companyId, @Nome, @Email, @Papel, true, true)
                    """, new { userId, companyId = s.CompanyId, d.Nome, d.Email, d.Papel }, tx);
                await GravarPermissoesAsync(conn, tx, s.CompanyId, userId, d);
                await GravarTelasAsync(conn, tx, s.CompanyId, userId, s.UserId, excecoes, tabela);
                await tx.CommitAsync(ct);
            }
            catch (Exception ex) when (ex is NpgsqlException or InvalidOperationException)
            {
                await auth.DeleteUserAsync(userId, CancellationToken.None);
                return Results.Ok(new UsuarioSalvo(false, Message: "Não foi possível gravar o cadastro. Nada foi criado."));
            }
            return Results.Ok(new UsuarioSalvo(true, userId, "Usuário cadastrado.", SenhaTemporaria: senha));
        }).RequireSupplySession();

        // Alterar: o e-mail é o login e não muda por aqui. Ativo liga/desliga o login no Auth;
        // se o banco falhar depois, o Auth volta ao que era.
        app.MapPut("/usuarios/{id:guid}", async (Guid id, UsuarioDados input, HttpContext http, NpgsqlDataSource db, SupabaseAuth auth, CancellationToken ct) =>
        {
            var s = http.GetSession();
            if (!Admin(s)) return Results.Ok(new UsuarioSalvo(false, Message: SoAdmin));
            await using var conn = await db.OpenConnectionAsync(ct);
            var alvo = await AlvoAsync(conn, s.CompanyId, id);
            if (alvo is null) return Results.Ok(new UsuarioSalvo(false, Message: "Usuário não encontrado."));

            var lido = U.Validar(input with { Email = alvo.Email });
            if (!lido.Ok) return Results.Ok(new UsuarioSalvo(false, Message: "Confira os campos destacados.", Errors: lido.Erros));
            var d = lido.Valor!;
            if (!await DoGrupoAsync(conn, s.CompanyId, d))
                return Results.Ok(new UsuarioSalvo(false, Message: "Há empresas ou setores que não são deste grupo. Feche a janela e abra de novo."));

            var admins = await conn.ExecuteScalarAsync<int>(
                "select count(*)::int from public.users where company_id = @companyId and role = 'ADMIN' and active", new { companyId = s.CompanyId });
            if (U.ErroMudancaAcesso(s.UserId, id, alvo.Role, alvo.Active, d.Papel, d.Ativo, admins) is { } bloqueio)
                return Results.Ok(new UsuarioSalvo(false, Message: bloqueio));

            var excecoes = Permissoes.Excecoes(d.Papel, d.Telas);
            var tabela = await PermissoesUsuario.TabelaExisteAsync(conn);
            if (!tabela && excecoes.Count > 0) return Results.Ok(new UsuarioSalvo(false, Message: SemTabela));

            var mudouAtivo = d.Ativo != alvo.Active;
            if (mudouAtivo && !await auth.SetBannedAsync(id, !d.Ativo, ct))
                return Results.Ok(new UsuarioSalvo(false, Message: "Não foi possível alterar o acesso. Tente novamente."));
            try
            {
                await using var tx = await conn.BeginTransactionAsync(ct);
                // Repete o papel e o ativo lidos no WHERE: se outra pessoa mudou no meio, nada é gravado.
                var gravou = await conn.ExecuteAsync(
                    """
                    update public.users set name = @Nome, role = @Papel, active = @Ativo, updated_at = now()
                    where id = @id and company_id = @companyId and role = @papelAntes and active = @ativoAntes
                    """, new { d.Nome, d.Papel, d.Ativo, id, companyId = s.CompanyId, papelAntes = alvo.Role, ativoAntes = alvo.Active }, tx);
                if (gravou == 0)
                {
                    await tx.RollbackAsync(ct);
                    if (mudouAtivo) await auth.SetBannedAsync(id, !alvo.Active, CancellationToken.None);
                    return Results.Ok(new UsuarioSalvo(false, Message: "Outra pessoa alterou este usuário agora há pouco. Feche a janela e abra de novo."));
                }
                await GravarPermissoesAsync(conn, tx, s.CompanyId, id, d);
                await GravarTelasAsync(conn, tx, s.CompanyId, id, s.UserId, excecoes, tabela);
                await tx.CommitAsync(ct);
            }
            catch (Exception ex) when (ex is NpgsqlException or InvalidOperationException)
            {
                if (mudouAtivo) await auth.SetBannedAsync(id, !alvo.Active, CancellationToken.None);
                return Results.Ok(new UsuarioSalvo(false, Message: "Não foi possível salvar. Tente novamente."));
            }
            return Results.Ok(new UsuarioSalvo(true, id, "Usuário salvo."));
        }).RequireSupplySession();

        // Senha digitada pelo administrador (decisão de 03/12/2026). Não vale para si mesmo
        // (Meu perfil pede a senha atual) nem para quem está desativado.
        app.MapPut("/usuarios/{id:guid}/senha", async (Guid id, SenhaUsuarioRequest input, HttpContext http, NpgsqlDataSource db, SupabaseAuth auth, CancellationToken ct) =>
        {
            var s = http.GetSession();
            if (!Admin(s)) return Results.Ok(new UsuarioSalvo(false, Message: SoAdmin));
            if (id == s.UserId) return Results.Ok(new UsuarioSalvo(false, Message: "Para a sua senha, use Trocar senha no Meu perfil."));
            var senha = input.Senha ?? "";
            if (U.ValidarSenha(senha, senha) is { } erro)
                return Results.Ok(new UsuarioSalvo(false, Message: erro.Mensagem, Errors: new Dictionary<string, string> { [erro.Campo] = erro.Mensagem }));
            await using var conn = await db.OpenConnectionAsync(ct);
            var alvo = await AlvoAsync(conn, s.CompanyId, id);
            if (alvo is null) return Results.Ok(new UsuarioSalvo(false, Message: "Usuário não encontrado."));
            if (!alvo.Active) return Results.Ok(new UsuarioSalvo(false, Message: "Reative o acesso antes de alterar a senha."));
            if (!await auth.SetPasswordAsync(id, senha, ct))
                return Results.Ok(new UsuarioSalvo(false, Message: "O Supabase recusou a senha. Use pelo menos 8 caracteres, com letras e números, e tente outra."));
            await conn.ExecuteAsync(
                "update public.users set must_change_password = @exigir, updated_at = now() where id = @id and company_id = @companyId",
                new { exigir = input.ExigirTroca, id, companyId = s.CompanyId });
            return Results.Ok(new UsuarioSalvo(true, id, input.ExigirTroca ? "Senha alterada. No próximo acesso, a pessoa escolhe uma nova." : "Senha alterada."));
        }).RequireSupplySession();

        app.MapPost("/usuarios/{id:guid}/senha", async (Guid id, HttpContext http, NpgsqlDataSource db, SupabaseAuth auth, CancellationToken ct) =>
        {
            var s = http.GetSession();
            if (!Admin(s)) return Results.Ok(new UsuarioSalvo(false, Message: SoAdmin));
            if (id == s.UserId) return Results.Ok(new UsuarioSalvo(false, Message: "Para a sua senha, use Trocar senha no Meu perfil."));
            await using var conn = await db.OpenConnectionAsync(ct);
            var alvo = await AlvoAsync(conn, s.CompanyId, id);
            if (alvo is null) return Results.Ok(new UsuarioSalvo(false, Message: "Usuário não encontrado."));
            if (!alvo.Active) return Results.Ok(new UsuarioSalvo(false, Message: "Reative o acesso antes de gerar uma nova senha."));

            var senha = NovaSenha();
            if (!await auth.SetPasswordAsync(id, senha, ct))
                return Results.Ok(new UsuarioSalvo(false, Message: "Não foi possível gerar a senha. Tente novamente."));
            await conn.ExecuteAsync(
                "update public.users set must_change_password = true, updated_at = now() where id = @id and company_id = @companyId",
                new { id, companyId = s.CompanyId });
            return Results.Ok(new UsuarioSalvo(true, id, "Nova senha gerada.", SenhaTemporaria: senha));
        }).RequireSupplySession();
    }
}
