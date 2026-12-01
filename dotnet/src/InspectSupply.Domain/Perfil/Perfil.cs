namespace InspectSupply.Domain.Perfil;

// "Meu perfil": regras puras, iguais às da versão web (lib/profile/userProfile.ts e
// app/actions/profile.ts), para as duas versões gravarem do mesmo jeito.
// - O perfil altera só o NOME DE EXIBIÇÃO (users.display_name), nunca o nome legal.
// - A foto vai para o bucket público "user-avatars" e a URL pública fica em users.avatar_url.
public static class Perfil
{
    public const int MaxNomeExibicao = 80;
    public const string BucketFotos = "user-avatars";
    public const int MaxBytesFoto = 2 * 1024 * 1024;
    public const int MinSenha = 8;

    // Únicas chaves que o formulário do perfil pode enviar. Qualquer outra faz o servidor
    // recusar a requisição inteira (não basta a tela esconder).
    public static readonly IReadOnlySet<string> CamposPermitidos = new HashSet<string> { "displayName", "avatar", "removeAvatar" };

    public static IReadOnlyList<string> CamposProibidos(IEnumerable<string> chaves) =>
        chaves.Distinct().Where(c => !CamposPermitidos.Contains(c)).ToList();

    public sealed record NomeResultado(bool Ok, string? Valor, string? Erro);

    // Vazio = null (volta a usar o nome legal). Espaços repetidos viram um só.
    public static NomeResultado LerNomeExibicao(string? bruto)
    {
        var texto = string.Join(' ', (bruto ?? "").Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries));
        if (texto.Length == 0) return new(true, null, null);
        if (texto.Length > MaxNomeExibicao) return new(false, null, $"Use até {MaxNomeExibicao} caracteres.");
        return new(true, texto, null);
    }

    // Nome mostrado no sistema: o de exibição, ou o legal quando vazio.
    // Iniciais do círculo do usuário: primeira letra do primeiro e do último nome
    // ("Gabriel Malheiro" -> "GM"; "Ana" -> "A"; vazio -> "?").
    public static string Iniciais(string? nome)
    {
        var partes = (nome ?? "").Split(' ', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
        if (partes.Length == 0) return "?";
        var primeira = char.ToUpperInvariant(partes[0][0]).ToString();
        return partes.Length == 1 ? primeira : primeira + char.ToUpperInvariant(partes[^1][0]);
    }

    public static string NomeEfetivo(string nomeLegal, string? nomeExibicao) =>
        string.IsNullOrWhiteSpace(nomeExibicao) ? nomeLegal.Trim() : nomeExibicao.Trim();

    // Tipo real da imagem pela assinatura dos bytes (não confia no que o arquivo diz ser).
    public static string? TipoDaImagem(ReadOnlySpan<byte> b)
    {
        if (b.Length >= 8 && b[0] == 0x89 && b[1] == 0x50 && b[2] == 0x4E && b[3] == 0x47 && b[4] == 0x0D && b[5] == 0x0A && b[6] == 0x1A && b[7] == 0x0A) return "image/png";
        if (b.Length >= 3 && b[0] == 0xFF && b[1] == 0xD8 && b[2] == 0xFF) return "image/jpeg";
        if (b.Length >= 12 && b[0] == 0x52 && b[1] == 0x49 && b[2] == 0x46 && b[3] == 0x46 && b[8] == 0x57 && b[9] == 0x45 && b[10] == 0x42 && b[11] == 0x50) return "image/webp";
        return null;
    }

    public static string Extensao(string tipo) => tipo switch
    {
        "image/png" => "png",
        "image/jpeg" => "jpg",
        "image/webp" => "webp",
        _ => throw new ArgumentOutOfRangeException(nameof(tipo)),
    };

    // Caminho novo a cada envio: a URL muda e nenhum cache mostra a foto antiga.
    public static string CaminhoFoto(Guid userId, string tipo, DateTimeOffset agora) =>
        $"{userId}/avatar-{agora.ToUnixTimeMilliseconds()}.{Extensao(tipo)}";

    public static string UrlPublica(string supabaseUrl, string caminho) =>
        $"{supabaseUrl.TrimEnd('/')}/storage/v1/object/public/{BucketFotos}/{caminho}";

    // Caminho do objeto no bucket a partir da URL pública salva (para apagar a foto antiga).
    public static string? CaminhoDaUrl(string? url)
    {
        if (string.IsNullOrEmpty(url)) return null;
        var marca = $"/storage/v1/object/public/{BucketFotos}/";
        var i = url.IndexOf(marca, StringComparison.Ordinal);
        return i < 0 ? null : Uri.UnescapeDataString(url[(i + marca.Length)..]);
    }

    // Troca de senha no perfil: em branco = não troca; senão exige a atual, a nova com
    // pelo menos 8 caracteres e a confirmação igual. Devolve o erro (campo, mensagem) ou null.
    public static (string Campo, string Mensagem)? ValidarTrocaDeSenha(string atual, string nova, string confirmacao)
    {
        if (atual.Length == 0 && nova.Length == 0 && confirmacao.Length == 0) return null;
        if (atual.Length == 0) return ("atual", "Informe a senha atual.");
        if (nova.Length < MinSenha) return ("nova", $"Use pelo menos {MinSenha} caracteres.");
        if (nova != confirmacao) return ("confirmacao", "A confirmação não confere com a nova senha.");
        if (nova == atual) return ("nova", "A nova senha precisa ser diferente da atual.");
        return null;
    }

    public static bool QuerTrocarSenha(string atual, string nova, string confirmacao) =>
        atual.Length > 0 || nova.Length > 0 || confirmacao.Length > 0;
}
