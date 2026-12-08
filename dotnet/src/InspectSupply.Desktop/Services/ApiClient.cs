using System.IO;
using System.Net;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using InspectSupply.Domain.Contracts;

namespace InspectSupply.Desktop.Services;

// Falha de comunicação com a API, com texto pronto para a pessoa.
public sealed class ApiException(string message) : Exception(message);

// Única porta do app para os dados: tudo passa pela API (o app não guarda
// nenhuma chave do Supabase nem do banco). O token de acesso fica só na
// memória; o de renovação, se a pessoa pedir "manter conectado", fica no
// disco criptografado pelo Windows (DPAPI, só este usuário do Windows abre).
public sealed class ApiClient
{
    public static ApiClient Current { get; private set; } = null!;

    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);
    private static readonly string SessionFile = Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "InspectSupply", "session.bin");

    private readonly HttpClient _http;
    private readonly SemaphoreSlim _refreshGate = new(1, 1);
    private TokenResponse? _tokens;
    private DateTimeOffset _expiresAt;
    private bool _remember;

    public MeResponse? Me { get; private set; }

    // A sessão acabou (renovação recusada): o app volta para a tela de login.
    public event Action? SessionExpired;

    private ApiClient(Uri baseAddress)
    {
        _http = new HttpClient { BaseAddress = baseAddress, Timeout = TimeSpan.FromSeconds(60) };
        _http.DefaultRequestHeaders.UserAgent.ParseAdd("InspectSupplyDesktop/1.0");
    }

    public static void Initialize(Uri baseAddress) => Current = new ApiClient(baseAddress);

    // ---- Login ----

    public async Task<string?> LoginAsync(string email, string password, bool remember)
    {
        try
        {
            using var response = await _http.PostAsJsonAsync("/auth/login", new LoginRequest(email, password), Json);
            if (response.StatusCode == HttpStatusCode.TooManyRequests) return "Muitas tentativas. Aguarde um minuto e tente de novo.";
            if (!response.IsSuccessStatusCode) return "E-mail ou senha incorretos.";
            var tokens = await response.Content.ReadFromJsonAsync<TokenResponse>(Json);
            if (tokens is null) return "Resposta inválida do servidor.";
            _remember = remember;
            SetTokens(tokens);
            return await LoadMeAsync() ? null : "Seu acesso ao Supply não está ativo. Fale com o administrador.";
        }
        catch (HttpRequestException)
        {
            return "Não foi possível falar com o servidor do Supply. Confira sua conexão.";
        }
        catch (TaskCanceledException)
        {
            return "O servidor demorou para responder. Tente novamente.";
        }
    }

    // Volta à sessão salva ("manter conectado"), se houver e ainda valer.
    public async Task<bool> TryResumeAsync()
    {
        var refresh = ReadSavedRefreshToken();
        if (refresh is null) return false;
        _remember = true;
        try
        {
            return await RefreshAsync(refresh) && await LoadMeAsync();
        }
        catch (HttpRequestException)
        {
            return false;
        }
    }

    // O que a pessoa pode fazer mudou (permissões, setores, nome ou foto): o menu e os
    // botões se atualizam sem precisar sair e entrar de novo (pedido de 08/12/2026).
    public event Action? MeMudou;

    public async Task<bool> LoadMeAsync()
    {
        try
        {
            var novo = await GetAsync<MeResponse>("/me");
            Trocar(novo);
            return novo is not null;
        }
        catch (ApiException)
        {
            return false;
        }
    }

    private bool _atualizandoMe;
    private DateTimeOffset _ultimaAtualizacaoMe;

    // Busca o /me de novo em segundo plano (relógio, janela de volta ao foco, cadastro salvo).
    // Falha de conexão não derruba nada: fica o que já estava e tenta de novo na próxima.
    // `ja`: ignora o intervalo mínimo (logo depois de salvar um usuário ou setor).
    public async Task AtualizarMeAsync(bool ja = false)
    {
        if (_tokens is null || Me is null || _atualizandoMe) return;
        if (!ja && DateTimeOffset.UtcNow - _ultimaAtualizacaoMe < TimeSpan.FromSeconds(5)) return;
        _atualizandoMe = true;
        try
        {
            if (await GetAsync<MeResponse>("/me") is { } novo && _tokens is not null) Trocar(novo);
        }
        catch (ApiException) { }
        finally
        {
            _ultimaAtualizacaoMe = DateTimeOffset.UtcNow;
            _atualizandoMe = false;
        }
    }

    private void Trocar(MeResponse? novo)
    {
        var mudou = Me is not null && novo is not null && !MesmoMe(Me, novo);
        Me = novo;
        if (mudou) MeMudou?.Invoke();
    }

    // Igualdade de verdade (o record compara as listas pela referência).
    public static bool MesmoMe(MeResponse? a, MeResponse? b)
    {
        if (a is null || b is null) return a is null && b is null;
        static bool Iguais(IReadOnlyList<string>? x, IReadOnlyList<string>? y) =>
            x is null || y is null ? x is null && y is null : x.SequenceEqual(y);
        return a with { Departments = null, Permissoes = null } == b with { Departments = null, Permissoes = null }
               && Iguais(a.Departments, b.Departments) && Iguais(a.Permissoes, b.Permissoes);
    }

    public async Task LogoutAsync()
    {
        try { using var _ = await SendAsync(() => new HttpRequestMessage(HttpMethod.Post, "/auth/logout"), retryOnUnauthorized: false); }
        catch (Exception ex) when (ex is HttpRequestException or ApiException or TaskCanceledException) { }
        Clear();
    }

    public async Task<string?> RecoverAsync(string email)
    {
        try
        {
            using var response = await _http.PostAsJsonAsync("/auth/recover", new RecoverRequest(email), Json);
            var result = await response.Content.ReadFromJsonAsync<ActionResult>(Json);
            return result?.Message;
        }
        catch (HttpRequestException)
        {
            return "Não foi possível falar com o servidor do Supply.";
        }
    }

    private void Clear()
    {
        _tokens = null;
        Me = null;
        try { File.Delete(SessionFile); } catch (IOException) { }
    }

    // ---- Tokens ----

    private void SetTokens(TokenResponse tokens)
    {
        _tokens = tokens;
        _expiresAt = DateTimeOffset.UtcNow.AddSeconds(tokens.ExpiresIn);
        if (_remember) SaveRefreshToken(tokens.RefreshToken);
    }

    private async Task<bool> RefreshAsync(string refreshToken)
    {
        using var response = await _http.PostAsJsonAsync("/auth/refresh", new RefreshRequest(refreshToken), Json);
        if (!response.IsSuccessStatusCode) { Clear(); return false; }
        var tokens = await response.Content.ReadFromJsonAsync<TokenResponse>(Json);
        if (tokens is null) return false;
        SetTokens(tokens);
        return true;
    }

    private async Task<bool> EnsureFreshAsync(bool force = false)
    {
        if (_tokens is null) return false;
        if (!force && DateTimeOffset.UtcNow < _expiresAt.AddSeconds(-60)) return true;
        await _refreshGate.WaitAsync();
        try
        {
            if (!force && DateTimeOffset.UtcNow < _expiresAt.AddSeconds(-60)) return true;
            return _tokens is not null && await RefreshAsync(_tokens.RefreshToken);
        }
        finally
        {
            _refreshGate.Release();
        }
    }

    private static void SaveRefreshToken(string token)
    {
        try
        {
            Directory.CreateDirectory(Path.GetDirectoryName(SessionFile)!);
            File.WriteAllBytes(SessionFile, ProtectedData.Protect(Encoding.UTF8.GetBytes(token), null, DataProtectionScope.CurrentUser));
        }
        catch (Exception ex) when (ex is IOException or CryptographicException or UnauthorizedAccessException) { }
    }

    private static string? ReadSavedRefreshToken()
    {
        try
        {
            return File.Exists(SessionFile) ? Encoding.UTF8.GetString(ProtectedData.Unprotect(File.ReadAllBytes(SessionFile), null, DataProtectionScope.CurrentUser)) : null;
        }
        catch (Exception ex) when (ex is IOException or CryptographicException or UnauthorizedAccessException)
        {
            return null;
        }
    }

    // ---- Chamadas ----

    private async Task<HttpResponseMessage> SendAsync(Func<HttpRequestMessage> build, bool retryOnUnauthorized = true)
    {
        if (!await EnsureFreshAsync()) { SessionExpired?.Invoke(); throw new ApiException("Sua sessão terminou. Entre novamente."); }

        HttpResponseMessage response;
        try
        {
            var request = build();
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", _tokens!.AccessToken);
            response = await _http.SendAsync(request);
            if (response.StatusCode == HttpStatusCode.Unauthorized && retryOnUnauthorized)
            {
                response.Dispose();
                if (!await EnsureFreshAsync(force: true)) { SessionExpired?.Invoke(); throw new ApiException("Sua sessão terminou. Entre novamente."); }
                var retry = build();
                retry.Headers.Authorization = new AuthenticationHeaderValue("Bearer", _tokens!.AccessToken);
                response = await _http.SendAsync(retry);
                if (response.StatusCode == HttpStatusCode.Unauthorized) { SessionExpired?.Invoke(); throw new ApiException("Sua sessão terminou. Entre novamente."); }
            }
        }
        catch (HttpRequestException)
        {
            throw new ApiException("Não foi possível falar com o servidor do Supply. Confira sua conexão.");
        }
        catch (TaskCanceledException)
        {
            throw new ApiException("O servidor demorou para responder. Tente novamente.");
        }

        if ((int)response.StatusCode >= 500) { response.Dispose(); throw new ApiException("Erro no servidor do Supply. Tente novamente em instantes."); }
        return response;
    }

    public async Task<T?> GetAsync<T>(string path)
    {
        using var response = await SendAsync(() => new HttpRequestMessage(HttpMethod.Get, path));
        if (response.StatusCode == HttpStatusCode.NotFound) return default;
        if (!response.IsSuccessStatusCode) throw new ApiException("Não foi possível carregar os dados.");
        return await response.Content.ReadFromJsonAsync<T>(Json);
    }

    private async Task<ActionResult> ReadResultAsync(HttpResponseMessage response)
    {
        if (response.StatusCode == HttpStatusCode.NoContent) return new ActionResult(true);
        if (!response.IsSuccessStatusCode) return ActionResult.Fail("Não foi possível concluir. Tente novamente.");
        return await response.Content.ReadFromJsonAsync<ActionResult>(Json) ?? ActionResult.Fail("Resposta inválida do servidor.");
    }

    public async Task<ActionResult> PostAsync(string path, object? body = null)
    {
        using var response = await SendAsync(() => new HttpRequestMessage(HttpMethod.Post, path) { Content = JsonContent.Create(body ?? new { }, options: Json) });
        return await ReadResultAsync(response);
    }

    public async Task<ActionResult> PutAsync(string path, object body)
    {
        using var response = await SendAsync(() => new HttpRequestMessage(HttpMethod.Put, path) { Content = JsonContent.Create(body, options: Json) });
        return await ReadResultAsync(response);
    }

    // POST/PUT que devolvem uma resposta própria (ex.: UsuarioSalvo, com a senha temporária).
    public Task<T> PostAsync<T>(string path, object body) where T : class => SendForAsync<T>(HttpMethod.Post, path, body);
    public Task<T> PutAsync<T>(string path, object body) where T : class => SendForAsync<T>(HttpMethod.Put, path, body);

    private async Task<T> SendForAsync<T>(HttpMethod method, string path, object body) where T : class
    {
        using var response = await SendAsync(() => new HttpRequestMessage(method, path) { Content = JsonContent.Create(body, options: Json) });
        if (!response.IsSuccessStatusCode) throw new ApiException("Não foi possível concluir. Tente novamente.");
        return await response.Content.ReadFromJsonAsync<T>(Json) ?? throw new ApiException("Resposta inválida do servidor.");
    }

    public async Task<ActionResult> DeleteAsync(string path)
    {
        using var response = await SendAsync(() => new HttpRequestMessage(HttpMethod.Delete, path));
        return await ReadResultAsync(response);
    }

    // multipart/form-data (item com foto). `fields` é recriado a cada tentativa.
    public async Task<ActionResult> PostFormAsync(string path, IReadOnlyDictionary<string, string> fields, (byte[] Bytes, string FileName, string ContentType)? file)
    {
        using var response = await SendAsync(() =>
        {
            var form = new MultipartFormDataContent();
            foreach (var (key, value) in fields) form.Add(new StringContent(value ?? ""), key);
            if (file is { } f)
            {
                var content = new ByteArrayContent(f.Bytes);
                content.Headers.ContentType = new MediaTypeHeaderValue(f.ContentType);
                form.Add(content, "photo", f.FileName);
            }
            return new HttpRequestMessage(HttpMethod.Post, path) { Content = form };
        });
        return await ReadResultAsync(response);
    }

    // currentPassword: obrigatória fora do primeiro acesso (troca pelo Meu perfil).
    public async Task<string?> ChangePasswordAsync(string newPassword, string? currentPassword = null)
    {
        var result = await PostAsync("/auth/password", new ChangePasswordRequest(newPassword, currentPassword));
        if (!result.Ok) return result.Message;
        await LoadMeAsync();
        return null;
    }

    // Meu perfil: nome de exibição e foto (nova ou removida). Recarrega o /me ao salvar.
    public async Task<ProfileResult> SaveProfileAsync(string displayName, (byte[] Bytes, string FileName, string ContentType)? avatar, bool removeAvatar)
    {
        using var response = await SendAsync(() =>
        {
            var form = new MultipartFormDataContent { { new StringContent(displayName), "displayName" } };
            if (avatar is { } f)
            {
                var content = new ByteArrayContent(f.Bytes);
                content.Headers.ContentType = new MediaTypeHeaderValue(f.ContentType);
                form.Add(content, "avatar", f.FileName);
            }
            else if (removeAvatar)
            {
                form.Add(new StringContent("1"), "removeAvatar");
            }
            return new HttpRequestMessage(HttpMethod.Post, "/me/perfil") { Content = form };
        });
        if (!response.IsSuccessStatusCode) return new ProfileResult(false, "Não foi possível salvar. Tente novamente.", "", null);
        var result = await response.Content.ReadFromJsonAsync<ProfileResult>(Json) ?? new ProfileResult(false, "Resposta inválida do servidor.", "", null);
        if (result.Ok) await LoadMeAsync();
        return result;
    }
}
