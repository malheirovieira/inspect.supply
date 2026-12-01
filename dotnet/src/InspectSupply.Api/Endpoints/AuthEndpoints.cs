using Dapper;
using InspectSupply.Api.Infra;
using InspectSupply.Api.Requisicoes;
using InspectSupply.Domain.Contracts;
using InspectSupply.Domain.Requisicoes;
using Npgsql;

namespace InspectSupply.Api.Endpoints;

public static class AuthEndpoints
{
    public static void MapAuth(this WebApplication app)
    {
        var auth = app.MapGroup("/auth");

        auth.MapPost("/login", async (LoginRequest input, SupabaseAuth supabase, CancellationToken ct) =>
        {
            var email = (input.Email ?? "").Trim().ToLowerInvariant();
            if (email.Length == 0 || string.IsNullOrEmpty(input.Password)) return Results.BadRequest(ActionResult.Fail("Informe e-mail e senha."));
            var token = await supabase.SignInAsync(email, input.Password, ct);
            return token is null ? Results.Json(ActionResult.Fail("E-mail ou senha incorretos."), statusCode: 401) : Results.Ok(token);
        }).RequireRateLimiting("auth");

        auth.MapPost("/refresh", async (RefreshRequest input, SupabaseAuth supabase, CancellationToken ct) =>
        {
            var token = string.IsNullOrEmpty(input.RefreshToken) ? null : await supabase.RefreshAsync(input.RefreshToken, ct);
            return token is null ? Results.Unauthorized() : Results.Ok(token);
        }).RequireRateLimiting("auth");

        auth.MapPost("/recover", async (RecoverRequest input, SupabaseAuth supabase, CancellationToken ct) =>
        {
            var email = (input.Email ?? "").Trim().ToLowerInvariant();
            if (email.Contains('@')) await supabase.RecoverAsync(email, ct);
            // Mesma resposta exista ou não a conta.
            return Results.Ok(ActionResult.Success(Guid.Empty, "Se o e-mail estiver cadastrado, enviaremos um link para criar uma nova senha."));
        }).RequireRateLimiting("auth");

        auth.MapPost("/logout", async (HttpContext http, SupabaseAuth supabase, CancellationToken ct) =>
        {
            await supabase.SignOutAsync(http.GetSession().AccessToken, ct);
            return Results.NoContent();
        }).RequireSupplySession();

        auth.MapPost("/password", async (ChangePasswordRequest input, HttpContext http, SupabaseAuth supabase, NpgsqlDataSource db, CancellationToken ct) =>
        {
            var s = http.GetSession();
            var password = input.NewPassword ?? "";
            if (password.Length < 8) return Results.Ok(ActionResult.Fail("Use pelo menos 8 caracteres.", new Dictionary<string, string> { ["newPassword"] = "Use pelo menos 8 caracteres." }));
            var error = await supabase.ChangePasswordAsync(s.AccessToken, password, ct);
            if (error is not null) return Results.Ok(ActionResult.Fail(error, new Dictionary<string, string> { ["newPassword"] = error }));
            await using var conn = await db.OpenConnectionAsync(ct);
            await conn.ExecuteAsync("update public.users set must_change_password = false, updated_at = now() where id = @userId and company_id = @companyId", new { userId = s.UserId, companyId = s.CompanyId });
            return Results.Ok(ActionResult.Success(s.UserId, "Senha alterada."));
        }).RequireSupplySession();

        // Sessão + o que aparece no menu (cada ação confere tudo de novo no servidor).
        app.MapGet("/me", async (HttpContext http, RequisitionQueries queries) =>
        {
            var s = http.GetSession();
            var member = await queries.LoadMembershipAsync(s.CompanyId, s.UserId);
            var (gestor, diretor) = Access.ApprovalDepartments(member);
            return Results.Ok(new MeResponse(
                s.UserId, s.CompanyId, s.CompanyName, s.Role, s.Name, s.DisplayName, s.Email, s.AvatarUrl, s.MustChangePassword,
                CanRequest: member.Units.Any(u => u.CanRequest) && member.Departments.Any(d => d.CanCreate),
                IsApprover: gestor.Count > 0 || diretor.Count > 0,
                IsBuyer: member.Units.Any(u => u.CanBuy),
                IsReceiver: member.Units.Any(u => u.CanReceive)));
        }).RequireSupplySession();
    }
}
