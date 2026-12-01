using Npgsql;

namespace InspectSupply.Api.Infra;

// Configuração da API. Tudo vem de variável de ambiente ou de `dotnet user-secrets`
// (nunca do código nem do appsettings commitado). Aceita os mesmos nomes da versão
// web (NEXT_PUBLIC_SUPABASE_URL...) para facilitar a transição.
public sealed class SupplySettings
{
    public required string SupabaseUrl { get; init; }
    public required string SupabaseAnonKey { get; init; }
    public required string SupabaseServiceRoleKey { get; init; }
    public required string ConnectionString { get; init; }
    // Só para projetos Supabase com chave JWT legada (HS256). Sem ela, a API usa o JWKS.
    public string? SupabaseJwtSecret { get; init; }

    public string AuthIssuer => $"{SupabaseUrl.TrimEnd('/')}/auth/v1";

    public static SupplySettings From(IConfiguration config)
    {
        string Required(params string[] keys)
        {
            foreach (var key in keys)
                if (config[key] is { Length: > 0 } value) return value;
            throw new InvalidOperationException($"Configuração ausente: {keys[0]}. Defina a variável de ambiente ou use `dotnet user-secrets set {keys[0]} ...`.");
        }

        return new SupplySettings
        {
            SupabaseUrl = Required("SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_URL"),
            SupabaseAnonKey = Required("SUPABASE_ANON_KEY", "NEXT_PUBLIC_SUPABASE_ANON_KEY"),
            SupabaseServiceRoleKey = Required("SUPABASE_SERVICE_ROLE_KEY"),
            ConnectionString = ToNpgsql(Required("DATABASE_URL")),
            SupabaseJwtSecret = config["SUPABASE_JWT_SECRET"] is { Length: > 0 } secret ? secret : null,
        };
    }

    // Aceita a URL do Prisma (postgresql://user:senha@host:6543/postgres?pgbouncer=true)
    // ou uma connection string do Npgsql.
    internal static string ToNpgsql(string raw)
    {
        if (!raw.StartsWith("postgres://", StringComparison.OrdinalIgnoreCase) && !raw.StartsWith("postgresql://", StringComparison.OrdinalIgnoreCase))
            return raw;

        // Leitura manual (não usa System.Uri): a senha pode ter @ # / ? sem codificar.
        // O servidor é o que vem depois do ÚLTIMO @.
        var rest = raw[(raw.IndexOf("://", StringComparison.Ordinal) + 3)..];
        var at = rest.LastIndexOf('@');
        var userInfo = at >= 0 ? rest[..at] : "";
        var hostPart = at >= 0 ? rest[(at + 1)..] : rest;

        var queryStart = hostPart.IndexOf('?');
        var queryText = queryStart >= 0 ? hostPart[(queryStart + 1)..] : "";
        if (queryStart >= 0) hostPart = hostPart[..queryStart];
        var slash = hostPart.IndexOf('/');
        var database = slash >= 0 ? hostPart[(slash + 1)..] : "";
        var hostPort = slash >= 0 ? hostPart[..slash] : hostPart;
        var colon = hostPort.LastIndexOf(':');
        var host = colon >= 0 ? hostPort[..colon] : hostPort;
        var port = colon >= 0 && int.TryParse(hostPort[(colon + 1)..], out var p) ? p : 5432;
        if (host.Length == 0)
            throw new InvalidOperationException("DATABASE_URL inválida: não foi possível ler o servidor.");

        var userSep = userInfo.IndexOf(':');
        var query = System.Web.HttpUtility.ParseQueryString(queryText);
        var builder = new NpgsqlConnectionStringBuilder
        {
            Host = host,
            Port = port,
            Database = Uri.UnescapeDataString(database) is { Length: > 0 } db ? db : "postgres",
            Username = Uri.UnescapeDataString(userSep >= 0 ? userInfo[..userSep] : userInfo),
            Password = userSep >= 0 ? Uri.UnescapeDataString(userInfo[(userSep + 1)..]) : null,
            SslMode = SslMode.Require,
        };
        // Pooler de transação (porta 6543 / pgbouncer=true): sem estado entre comandos.
        if (query["pgbouncer"] == "true" || builder.Port == 6543)
        {
            builder.NoResetOnClose = true;
            builder.MaxAutoPrepare = 0;
        }
        return builder.ConnectionString;
    }
}
