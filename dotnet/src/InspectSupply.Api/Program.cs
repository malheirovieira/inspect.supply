using System.Data;
using System.Text;
using System.Threading.RateLimiting;
using Dapper;
using InspectSupply.Api.Endpoints;
using InspectSupply.Api.Infra;
using InspectSupply.Api.Requisicoes;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.IdentityModel.Tokens;
using Npgsql;

// API do Inspect Supply: única porta do app desktop para o banco e o Supabase.
// Segredos só por variável de ambiente / user-secrets (ver dotnet/README.md).

var builder = WebApplication.CreateBuilder(args);
var settings = SupplySettings.From(builder.Configuration);
builder.Services.AddSingleton(settings);

// ---- Banco (Postgres do Supabase; RLS ligado, a API usa a conexão de servidor) ----
DefaultTypeMap.MatchNamesWithUnderscores = true;
SqlMapper.AddTypeHandler(new DateOnlyHandler());
builder.Services.AddSingleton(_ => NpgsqlDataSource.Create(settings.ConnectionString));

// ---- Supabase ----
builder.Services.AddHttpClient<SupabaseAuth>();
builder.Services.AddHttpClient<SupabaseStorage>();
builder.Services.AddSingleton<SupabaseJwks>();

// ---- Token do Supabase Auth em cada chamada ----
builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme).AddJwtBearer();
builder.Services.AddOptions<JwtBearerOptions>(JwtBearerDefaults.AuthenticationScheme).Configure<SupabaseJwks>((options, jwks) =>
{
    options.MapInboundClaims = false;
    options.TokenValidationParameters = new TokenValidationParameters
    {
        ValidateIssuer = true,
        ValidIssuer = settings.AuthIssuer,
        ValidateAudience = true,
        ValidAudience = "authenticated",
        ValidateLifetime = true,
        ClockSkew = TimeSpan.FromSeconds(30),
        ValidateIssuerSigningKey = true,
    };
    if (settings.SupabaseJwtSecret is { } secret)
        options.TokenValidationParameters.IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(secret));
    else
        options.TokenValidationParameters.IssuerSigningKeyResolver = (_, _, kid, _) => jwks.Resolve(kid);
});
builder.Services.AddAuthorization();

// Login, renovação e recuperação: no máximo 10 tentativas por minuto por IP.
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.AddPolicy("auth", http => RateLimitPartition.GetFixedWindowLimiter(
        http.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        _ => new FixedWindowRateLimiterOptions { PermitLimit = 10, Window = TimeSpan.FromMinutes(1) }));
});

builder.Services.AddScoped<SessionFilter>();
builder.Services.AddScoped<PermissoesUsuario>();
builder.Services.AddScoped<RequisitionQueries>();
builder.Services.AddScoped<RequisitionCommands>();
builder.Services.ConfigureHttpJsonOptions(o => o.SerializerOptions.PropertyNamingPolicy = System.Text.Json.JsonNamingPolicy.CamelCase);

var app = builder.Build();

if (!app.Environment.IsDevelopment()) app.UseHttpsRedirection();
app.UseRateLimiter();
app.UseAuthentication();
app.UseAuthorization();

app.MapGet("/health", () => Results.Ok(new { ok = true }));
app.MapAuth();
app.MapRequisitions();
app.MapNotifications();
app.MapProfile();
app.MapFiltros();
app.MapEmpresas();
app.MapUsuarios();
app.MapSetores();

app.Run();

// Coluna `date` do Postgres ↔ DateOnly.
internal sealed class DateOnlyHandler : SqlMapper.TypeHandler<DateOnly>
{
    public override void SetValue(IDbDataParameter parameter, DateOnly value)
    {
        parameter.DbType = DbType.Date;
        parameter.Value = value;
    }

    public override DateOnly Parse(object value) => value switch
    {
        DateOnly d => d,
        DateTime dt => DateOnly.FromDateTime(dt),
        _ => DateOnly.Parse(value.ToString()!, System.Globalization.CultureInfo.InvariantCulture),
    };
}

public partial class Program;
