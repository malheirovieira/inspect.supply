using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using InspectSupply.Domain.Contracts;
using Microsoft.IdentityModel.Tokens;

namespace InspectSupply.Api.Infra;

// Supabase Auth (GoTrue) pela API REST. O app desktop nunca fala com o
// Supabase: ele chama a API, que guarda as chaves.
public sealed class SupabaseAuth(HttpClient http, SupplySettings settings)
{
    private sealed record GoTrueToken(
        [property: JsonPropertyName("access_token")] string AccessToken,
        [property: JsonPropertyName("refresh_token")] string RefreshToken,
        [property: JsonPropertyName("expires_in")] int ExpiresIn);

    private HttpRequestMessage Request(HttpMethod method, string path, object? body = null, string? bearer = null)
    {
        var request = new HttpRequestMessage(method, $"{settings.AuthIssuer}{path}");
        request.Headers.Add("apikey", settings.SupabaseAnonKey);
        if (bearer is not null) request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", bearer);
        if (body is not null) request.Content = JsonContent.Create(body);
        return request;
    }

    private async Task<TokenResponse?> TokenAsync(string grant, object body, CancellationToken ct)
    {
        using var response = await http.SendAsync(Request(HttpMethod.Post, $"/token?grant_type={grant}", body), ct);
        if (!response.IsSuccessStatusCode) return null;
        var token = await response.Content.ReadFromJsonAsync<GoTrueToken>(ct);
        return token is null ? null : new TokenResponse(token.AccessToken, token.RefreshToken, token.ExpiresIn);
    }

    public Task<TokenResponse?> SignInAsync(string email, string password, CancellationToken ct) =>
        TokenAsync("password", new { email, password }, ct);

    public Task<TokenResponse?> RefreshAsync(string refreshToken, CancellationToken ct) =>
        TokenAsync("refresh_token", new { refresh_token = refreshToken }, ct);

    public async Task SignOutAsync(string accessToken, CancellationToken ct)
    {
        using var response = await http.SendAsync(Request(HttpMethod.Post, "/logout", bearer: accessToken), ct);
    }

    // Encerra SÓ a sessão deste token (o /logout padrão encerra todas as da pessoa).
    public async Task SignOutLocalAsync(string accessToken, CancellationToken ct)
    {
        try { using var response = await http.SendAsync(Request(HttpMethod.Post, "/logout?scope=local", bearer: accessToken), ct); }
        catch (HttpRequestException) { }
    }

    // Confere a senha atual com um login de teste e encerra só essa sessão de teste.
    public async Task<bool> CheckPasswordAsync(string email, string password, CancellationToken ct)
    {
        var token = await SignInAsync(email, password, ct);
        if (token is null) return false;
        await SignOutLocalAsync(token.AccessToken, ct);
        return true;
    }

    // Link de recuperação por e-mail (o Supabase envia). Sempre "ok" para não revelar contas.
    public async Task RecoverAsync(string email, CancellationToken ct)
    {
        using var response = await http.SendAsync(Request(HttpMethod.Post, "/recover", new { email }), ct);
    }

    // Troca a senha da própria pessoa, com o token dela.
    public async Task<string?> ChangePasswordAsync(string accessToken, string newPassword, CancellationToken ct)
    {
        using var response = await http.SendAsync(Request(HttpMethod.Put, "/user", new { password = newPassword }, accessToken), ct);
        if (response.IsSuccessStatusCode) return null;
        var body = await response.Content.ReadAsStringAsync(ct);
        return body.Contains("same_password", StringComparison.OrdinalIgnoreCase) || body.Contains("should be different", StringComparison.OrdinalIgnoreCase)
            ? "A nova senha precisa ser diferente da atual."
            : body.Contains("weak", StringComparison.OrdinalIgnoreCase) ? "Senha fraca. Use pelo menos 8 caracteres, com letras e números." : "Não foi possível trocar a senha.";
    }
}

// Chaves públicas do Supabase Auth (JWKS) para validar o token em cada chamada,
// sem ir ao Supabase. Guardadas por 10 minutos; recarrega quando aparece uma chave nova.
public sealed class SupabaseJwks(IHttpClientFactory factory, SupplySettings settings)
{
    private readonly object _gate = new();
    private IList<SecurityKey> _keys = [];
    private DateTimeOffset _loadedAt = DateTimeOffset.MinValue;

    public IEnumerable<SecurityKey> Resolve(string? kid)
    {
        lock (_gate)
        {
            var stale = DateTimeOffset.UtcNow - _loadedAt > TimeSpan.FromMinutes(10);
            var unknown = kid is not null && _keys.All(k => k.KeyId != kid);
            if (stale || (unknown && DateTimeOffset.UtcNow - _loadedAt > TimeSpan.FromSeconds(30)))
            {
                try
                {
                    using var http = factory.CreateClient();
                    var json = http.GetStringAsync($"{settings.AuthIssuer}/.well-known/jwks.json").GetAwaiter().GetResult();
                    _keys = new JsonWebKeySet(json).GetSigningKeys();
                    _loadedAt = DateTimeOffset.UtcNow;
                }
                catch (Exception ex) when (ex is HttpRequestException or JsonException or ArgumentException)
                {
                    // Mantém as chaves anteriores; o token é recusado se nenhuma servir.
                }
            }
            return _keys;
        }
    }
}
