using System.Text.RegularExpressions;
using InspectSupply.Domain.Contracts;

namespace InspectSupply.Domain.Empresas;

// Regras do cadastro das empresas do grupo e do grupo empresarial (pedido de 01/12/2026).
// A API valida com estas regras antes de gravar; a tela usa as mesmas para avisar antes.
// Campos opcionais vazios viram null; CNPJ, CEP e telefone ficam só com os dígitos.
public static partial class Cadastro
{
    public const int MaxCodigo = 9999;

    public static readonly IReadOnlySet<string> Ufs = new HashSet<string>
    {
        "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA", "PB",
        "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO",
    };

    public sealed record Resultado<T>(T? Valor, IReadOnlyDictionary<string, string> Erros)
    {
        public bool Ok => Erros.Count == 0;
    }

    public static Resultado<EmpresaDados> ValidarEmpresa(EmpresaDados d)
    {
        var erros = new Dictionary<string, string>();
        if (d.Codigo is not { } codigo) erros["codigo"] = "Informe o código.";
        else if (codigo is < 1 or > MaxCodigo) erros["codigo"] = $"O código vai de 1 a {MaxCodigo}.";

        var razao = Texto(d.RazaoSocial);
        if (razao is null || razao.Length < 2 || razao.Length > 160) erros["razaoSocial"] = "Informe a razão social (2 a 160 caracteres).";
        var fantasia = Texto(d.NomeFantasia);
        if (fantasia is null || fantasia.Length < 2 || fantasia.Length > 120) erros["nomeFantasia"] = "Informe o nome fantasia (2 a 120 caracteres).";
        var sigla = Texto(d.Sigla)?.ToUpperInvariant();
        if (sigla is null || !SiglaValida().IsMatch(sigla)) erros["sigla"] = "A sigla tem de 2 a 6 letras ou números (ex.: ENG).";

        var comum = ValidarComum(d.Cnpj, d.InscricaoEstadual, d.Endereco, d.Telefone, d.Email, erros);
        var valor = new EmpresaDados(d.Codigo, razao ?? "", fantasia ?? "", sigla ?? "", comum.Cnpj, comum.Ie, comum.Endereco, comum.Telefone, comum.Email);
        return new Resultado<EmpresaDados>(erros.Count == 0 ? valor : null, erros);
    }

    public static Resultado<GrupoDados> ValidarGrupo(GrupoDados d)
    {
        var erros = new Dictionary<string, string>();
        var nome = Texto(d.Nome);
        if (nome is null || nome.Length < 2 || nome.Length > 120) erros["nome"] = "Informe o nome do grupo (2 a 120 caracteres).";
        var razao = Texto(d.RazaoSocial);
        if (razao is not null && (razao.Length < 2 || razao.Length > 160)) erros["razaoSocial"] = "A razão social tem de 2 a 160 caracteres.";

        var comum = ValidarComum(d.Cnpj, d.InscricaoEstadual, d.Endereco, d.Telefone, d.Email, erros);
        var valor = new GrupoDados(nome ?? "", razao, comum.Cnpj, comum.Ie, comum.Endereco, comum.Telefone, comum.Email);
        return new Resultado<GrupoDados>(erros.Count == 0 ? valor : null, erros);
    }

    private sealed record Comum(string? Cnpj, string? Ie, EnderecoDados Endereco, string? Telefone, string? Email);

    private static Comum ValidarComum(string? cnpjBruto, string? ieBruta, EnderecoDados e, string? telBruto, string? emailBruto, Dictionary<string, string> erros)
    {
        var cnpj = Digitos(cnpjBruto);
        if (cnpj is not null && !CnpjValido(cnpj)) erros["cnpj"] = "CNPJ inválido.";

        var ie = Texto(ieBruta)?.ToUpperInvariant();
        if (ie is not null && ie != "ISENTO")
        {
            ie = Digitos(ie);
            if (ie is null || ie.Length is < 2 or > 14) erros["inscricaoEstadual"] = "Inscrição estadual: só números (2 a 14) ou ISENTO.";
        }

        var cep = Digitos(e.Cep);
        if (cep is not null && cep.Length != 8) erros["cep"] = "O CEP tem 8 números.";
        var rua = Limite(e.Rua, 120, "rua", "A rua tem até 120 caracteres.", erros);
        var numero = Limite(e.Numero, 20, "numero", "O número tem até 20 caracteres.", erros);
        var bairro = Limite(e.Bairro, 80, "bairro", "O bairro tem até 80 caracteres.", erros);
        var cidade = Limite(e.Cidade, 80, "cidade", "A cidade tem até 80 caracteres.", erros);
        var uf = Texto(e.Uf)?.ToUpperInvariant();
        if (uf is not null && !Ufs.Contains(uf)) erros["uf"] = "UF inválida.";

        var telefone = Digitos(telBruto);
        if (telefone is not null && telefone.Length is < 10 or > 11) erros["telefone"] = "Telefone com DDD: 10 ou 11 números.";
        var email = Texto(emailBruto);
        if (email is not null && (email.Length > 160 || !EmailValido().IsMatch(email))) erros["email"] = "E-mail inválido.";

        return new Comum(cnpj, ie, new EnderecoDados(cep, rua, numero, bairro, cidade, uf), telefone, email);
    }

    private static string? Limite(string? bruto, int max, string campo, string mensagem, Dictionary<string, string> erros)
    {
        var t = Texto(bruto);
        if (t is not null && t.Length > max) erros[campo] = mensagem;
        return t;
    }

    // Texto sem espaços nas pontas; vazio vira null.
    public static string? Texto(string? s) => string.IsNullOrWhiteSpace(s) ? null : WhitespaceExtra().Replace(s.Trim(), " ");

    // Só os dígitos; sem nenhum, null.
    public static string? Digitos(string? s)
    {
        if (s is null) return null;
        var d = new string(s.Where(char.IsAsciiDigit).ToArray());
        return d.Length == 0 ? null : d;
    }

    // CNPJ com 14 dígitos e os dois dígitos verificadores certos (todos iguais não vale).
    public static bool CnpjValido(string? cnpj)
    {
        if (cnpj is null || cnpj.Length != 14 || !cnpj.All(char.IsAsciiDigit) || cnpj.Distinct().Count() == 1) return false;
        int Dv(int tamanho)
        {
            var pesos = tamanho == 12 ? new[] { 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2 } : new[] { 6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2 };
            var soma = 0;
            for (var i = 0; i < tamanho; i++) soma += (cnpj[i] - '0') * pesos[i];
            var resto = soma % 11;
            return resto < 2 ? 0 : 11 - resto;
        }
        return Dv(12) == cnpj[12] - '0' && Dv(13) == cnpj[13] - '0';
    }

    public static string FormatarCnpj(string? cnpj) =>
        cnpj is { Length: 14 } c ? $"{c[..2]}.{c[2..5]}.{c[5..8]}/{c[8..12]}-{c[12..]}" : cnpj ?? "";

    public static string FormatarCep(string? cep) => cep is { Length: 8 } c ? $"{c[..5]}-{c[5..]}" : cep ?? "";

    public static string FormatarTelefone(string? tel) => tel switch
    {
        { Length: 11 } t => $"({t[..2]}) {t[2..7]}-{t[7..]}",
        { Length: 10 } t => $"({t[..2]}) {t[2..6]}-{t[6..]}",
        _ => tel ?? "",
    };

    // Nome da empresa no topo: razão social (ou nome fantasia, se faltar).
    public static string NomeNoTopo(EmpresaResumo e) => string.IsNullOrWhiteSpace(e.RazaoSocial) ? e.NomeFantasia : e.RazaoSocial;

    [GeneratedRegex("^[A-Z0-9]{2,6}$")]
    private static partial Regex SiglaValida();

    [GeneratedRegex(@"^[^@\s]+@[^@\s]+\.[^@\s]+$")]
    private static partial Regex EmailValido();

    [GeneratedRegex(@"\s+")]
    private static partial Regex WhitespaceExtra();
}
