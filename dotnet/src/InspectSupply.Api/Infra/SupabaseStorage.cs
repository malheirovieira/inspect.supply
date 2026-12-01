using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json.Serialization;

namespace InspectSupply.Api.Infra;

// Supabase Storage com a chave de serviço (só no servidor). Bucket privado:
// a foto sai por link temporário, só para quem pode ver a requisição.
public sealed class SupabaseStorage(HttpClient http, SupplySettings settings)
{
    private sealed record SignedUrl(
        [property: JsonPropertyName("path")] string? Path,
        [property: JsonPropertyName("signedURL")] string? Url,
        [property: JsonPropertyName("error")] string? Error);

    private string Base => $"{settings.SupabaseUrl.TrimEnd('/')}/storage/v1";

    private HttpRequestMessage Request(HttpMethod method, string path)
    {
        var request = new HttpRequestMessage(method, $"{Base}{path}");
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", settings.SupabaseServiceRoleKey);
        request.Headers.Add("apikey", settings.SupabaseServiceRoleKey);
        return request;
    }

    private static string Escape(string path) => string.Join('/', path.Split('/').Select(Uri.EscapeDataString));

    public async Task<bool> UploadAsync(string bucket, string path, byte[] bytes, string contentType, CancellationToken ct)
    {
        var request = Request(HttpMethod.Post, $"/object/{bucket}/{Escape(path)}");
        request.Content = new ByteArrayContent(bytes);
        request.Content.Headers.ContentType = new MediaTypeHeaderValue(contentType);
        request.Headers.Add("x-upsert", "false");
        using var response = await http.SendAsync(request, ct);
        return response.IsSuccessStatusCode;
    }

    public async Task RemoveAsync(string bucket, IReadOnlyCollection<string> paths, CancellationToken ct)
    {
        if (paths.Count == 0) return;
        try
        {
            var request = Request(HttpMethod.Delete, $"/object/{bucket}");
            request.Content = JsonContent.Create(new { prefixes = paths });
            using var response = await http.SendAsync(request, ct);
        }
        catch (HttpRequestException)
        {
            // Arquivo órfão não impede a ação (igual à versão web).
        }
    }

    public async Task<IReadOnlyDictionary<string, string>> SignedUrlsAsync(string bucket, IReadOnlyCollection<string> paths, int seconds, CancellationToken ct)
    {
        var links = new Dictionary<string, string>();
        if (paths.Count == 0) return links;
        try
        {
            var request = Request(HttpMethod.Post, $"/object/sign/{bucket}");
            request.Content = JsonContent.Create(new { expiresIn = seconds, paths });
            using var response = await http.SendAsync(request, ct);
            if (!response.IsSuccessStatusCode) return links;
            var rows = await response.Content.ReadFromJsonAsync<List<SignedUrl>>(ct) ?? [];
            foreach (var row in rows)
                if (row is { Path: not null, Url: not null, Error: null }) links[row.Path] = $"{Base}{row.Url}";
        }
        catch (HttpRequestException)
        {
        }
        return links;
    }
}
