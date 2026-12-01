using Dapper;
using InspectSupply.Api.Infra;
using InspectSupply.Domain.Contracts;
using Npgsql;
using P = InspectSupply.Domain.Perfil.Perfil;

namespace InspectSupply.Api.Endpoints;

// "Meu perfil": a pessoa altera só o PRÓPRIO nome de exibição e a PRÓPRIA foto.
// O id vem SEMPRE da sessão; e-mail, papel, empresa e nome legal são só leitura.
// Mesmas regras da versão web (app/actions/profile.ts).
public static class ProfileEndpoints
{
    private sealed record UserRow(string Name, string? DisplayName, string? AvatarUrl);

    public static void MapProfile(this WebApplication app)
    {
        // multipart/form-data: displayName, avatar (arquivo) e removeAvatar ("1").
        app.MapPost("/me/perfil", async (HttpRequest request, HttpContext http, NpgsqlDataSource db, SupabaseStorage storage, SupplySettings settings, CancellationToken ct) =>
        {
            var s = http.GetSession();
            if (!request.HasFormContentType) return Results.BadRequest();
            var form = await request.ReadFormAsync(ct);

            // Qualquer campo fora dos editáveis: recusa tudo.
            var proibidos = P.CamposProibidos(form.Keys.Concat(form.Files.Select(f => f.Name)));
            if (proibidos.Count > 0) return Results.Ok(Falha($"Campo não editável pelo perfil: {string.Join(", ", proibidos)}."));

            await using var conn = await db.OpenConnectionAsync(ct);
            var user = await conn.QuerySingleOrDefaultAsync<UserRow>(
                "select name, display_name as DisplayName, avatar_url as AvatarUrl from public.users where id = @userId and company_id = @companyId",
                new { userId = s.UserId, companyId = s.CompanyId });
            if (user is null) return Results.Ok(Falha("Usuário não encontrado."));

            var nomeExibicao = user.DisplayName;
            if (form.ContainsKey("displayName"))
            {
                var lido = P.LerNomeExibicao(form["displayName"].ToString());
                if (!lido.Ok) return Results.Ok(Falha(lido.Erro!));
                nomeExibicao = lido.Valor;
            }

            var foto = user.AvatarUrl;
            var trocouFoto = false;
            if (form.Files.GetFile("avatar") is { Length: > 0 } arquivo)
            {
                if (arquivo.Length > P.MaxBytesFoto) return Results.Ok(Falha("A foto precisa ter até 2 MB."));
                using var buffer = new MemoryStream();
                await arquivo.CopyToAsync(buffer, ct);
                var bytes = buffer.ToArray();
                var tipo = P.TipoDaImagem(bytes);
                if (tipo is null) return Results.Ok(Falha("O arquivo não parece ser uma imagem PNG, JPG ou WebP."));
                var caminho = P.CaminhoFoto(s.UserId, tipo, DateTimeOffset.UtcNow);
                if (!await storage.UploadAsync(P.BucketFotos, caminho, bytes, tipo, ct))
                    return Results.Ok(Falha("Não foi possível enviar a foto. Tente novamente."));
                foto = P.UrlPublica(settings.SupabaseUrl, caminho);
                trocouFoto = true;
            }
            else if (form["removeAvatar"].ToString() == "1")
            {
                foto = null;
                trocouFoto = true;
            }

            await conn.ExecuteAsync(
                "update public.users set display_name = @nomeExibicao, avatar_url = @foto, updated_at = now() where id = @userId and company_id = @companyId",
                new { nomeExibicao, foto, userId = s.UserId, companyId = s.CompanyId });

            // Foto trocada ou removida: apaga o arquivo antigo do bucket.
            if (trocouFoto && P.CaminhoDaUrl(user.AvatarUrl) is { } antigo && antigo != P.CaminhoDaUrl(foto))
                await storage.RemoveAsync(P.BucketFotos, [antigo], ct);

            return Results.Ok(new ProfileResult(true, null, P.NomeEfetivo(user.Name, nomeExibicao), foto));
        }).RequireSupplySession().DisableAntiforgery().RequireRateLimiting("auth");
    }

    private static ProfileResult Falha(string erro) => new(false, erro, "", null);
}
