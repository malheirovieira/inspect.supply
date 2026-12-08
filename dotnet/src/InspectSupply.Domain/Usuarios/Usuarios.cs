using System.Text.RegularExpressions;
using InspectSupply.Domain.Contracts;
using InspectSupply.Domain.Empresas;
using InspectSupply.Domain.Requisicoes;

namespace InspectSupply.Domain.Usuarios;

// Cadastros › Usuários (pedido de 03/12/2026). As mesmas regras na janela e na API:
// dados do usuário, limpeza das permissões, travas para a conta nunca ficar sem
// administrador e a senha temporária. Regras herdadas de lib/users/userAccess.ts (web).
public static partial class Usuarios
{
    public static readonly IReadOnlyList<string> Papeis = [Roles.Admin, Roles.Buyer, Roles.Requester];

    public static readonly IReadOnlyDictionary<string, string> Dicas = new Dictionary<string, string>
    {
        [Roles.Admin] = "Tem tudo, sempre: todas as telas e ações, Usuários e Parametrização. Nas requisições, age em todas as empresas e setores, inclusive no próprio pedido; só aprova pela Diretoria onde estiver marcado.",
        [Roles.Buyer] = "Todas as telas de Compras, Estoque, Logística, Recebimento, Cadastros e Relatórios. Empresa e setor dizem onde compra, recebe e aprova.",
        [Roles.Requester] = "Faz e acompanha requisições, aprova nos setores em que for gestor e nas empresas em que for Diretoria, acompanha entregas e consulta o estoque.",
    };

    public static string Rotulo(string papel) => Roles.Labels.TryGetValue(papel, out var r) ? r : papel;

    public static Cadastro.Resultado<UsuarioDados> Validar(UsuarioDados d)
    {
        var erros = new Dictionary<string, string>();
        var nome = Cadastro.Texto(d.Nome);
        if (nome is null || nome.Length < 3 || nome.Length > 120) erros["nome"] = "Informe o nome completo (3 a 120 caracteres).";
        var email = d.Email?.Trim().ToLowerInvariant() ?? "";
        if (email.Length > 160 || !EmailValido().IsMatch(email)) erros["email"] = "E-mail inválido.";
        if (!Papeis.Contains(d.Papel)) erros["papel"] = "Escolha o grupo.";
        var telas = d.Telas?.Where(t => t is not null).Distinct().ToList();
        var valor = new UsuarioDados(nome ?? "", email, d.Papel, d.Ativo, LimparEmpresas(d.Empresas), LimparSetores(d.Setores), telas);
        return new Cadastro.Resultado<UsuarioDados>(erros.Count == 0 ? valor : null, erros);
    }

    // Uma linha por empresa (a primeira vale); linha sem nenhuma marcação não é gravada.
    public static IReadOnlyList<PermissaoEmpresa> LimparEmpresas(IEnumerable<PermissaoEmpresa>? linhas) =>
        (linhas ?? []).Where(p => p is not null && p.EmpresaId != Guid.Empty && (p.Pedir || p.Comprar || p.Receber || p.Diretoria))
            .DistinctBy(p => p.EmpresaId).ToList();

    public static IReadOnlyList<PermissaoSetor> LimparSetores(IEnumerable<PermissaoSetor>? linhas) =>
        (linhas ?? []).Where(p => p is not null && p.SetorId != Guid.Empty && (p.Criar || p.VerSetor || p.Gestor))
            .DistinctBy(p => p.SetorId).ToList();

    // Travas: ninguém se desativa nem tira o próprio papel de administrador, e o último
    // administrador ativo continua sendo. Devolve a mensagem do bloqueio, ou null.
    public static string? ErroMudancaAcesso(Guid autor, Guid alvo, string papelAtual, bool ativoAtual, string papelNovo, bool ativoNovo, int adminsAtivos)
    {
        var euMesmo = autor == alvo;
        if (euMesmo && !ativoNovo) return "Você não pode desativar o seu próprio acesso.";
        if (euMesmo && papelAtual == Roles.Admin && papelNovo != Roles.Admin) return "Você não pode tirar o seu próprio papel de administrador.";
        var perdeAdmin = papelAtual == Roles.Admin && ativoAtual && (papelNovo != Roles.Admin || !ativoNovo);
        if (perdeAdmin && adminsAtivos <= 1) return "A conta precisa de ao menos um administrador ativo.";
        return null;
    }

    // Senha definida pelo administrador: ao menos 8 caracteres, com letras e números, e a
    // confirmação igual. Devolve (campo, mensagem) ou null.
    public static (string Campo, string Mensagem)? ValidarSenha(string senha, string confirmacao)
    {
        if (senha.Length < Perfil.Perfil.MinSenha || !senha.Any(char.IsLetter) || !senha.Any(char.IsDigit))
            return ("senha", $"Use pelo menos {Perfil.Perfil.MinSenha} caracteres, com letras e números.");
        if (senha.Length > 72) return ("senha", "Use no máximo 72 caracteres.");
        if (senha != confirmacao) return ("confirmacao", "A confirmação não confere com a senha.");
        return null;
    }

    // Senha temporária: "Sp-" + 12 caracteres sem os que confundem (0/O, 1/l/I).
    // Quem chama passa os bytes aleatórios, para a regra continuar pura e testável.
    public static string SenhaTemporaria(ReadOnlySpan<byte> aleatorios)
    {
        const string alfabeto = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
        if (aleatorios.Length < 12) throw new ArgumentException("São precisos 12 bytes.", nameof(aleatorios));
        var corpo = new char[12];
        for (var i = 0; i < 12; i++) corpo[i] = alfabeto[aleatorios[i] % alfabeto.Length];
        return $"Sp-{new string(corpo)}";
    }

    [GeneratedRegex(@"^[^@\s]+@[^@\s]+\.[^@\s]+$")]
    private static partial Regex EmailValido();
}
