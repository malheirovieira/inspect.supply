using P = InspectSupply.Domain.Perfil.Perfil;

namespace InspectSupply.Domain.Tests;

public class PerfilTests
{
    [Theory]
    [InlineData("Gabriel Malheiro", "GM")]
    [InlineData("  ana  maria souza ", "AS")]
    [InlineData("Ana", "A")]
    [InlineData("", "?")]
    [InlineData(null, "?")]
    public void Iniciais_do_circulo_usam_primeiro_e_ultimo_nome(string? nome, string esperado) =>
        Assert.Equal(esperado, P.Iniciais(nome));

    [Theory]
    [InlineData("  Maria   Souza ", "Maria Souza")]
    [InlineData("", null)]
    [InlineData("   ", null)]
    public void Nome_de_exibicao_normaliza_espacos_e_vazio_volta_ao_legal(string bruto, string? esperado)
    {
        var r = P.LerNomeExibicao(bruto);
        Assert.True(r.Ok);
        Assert.Equal(esperado, r.Valor);
    }

    [Fact]
    public void Nome_de_exibicao_tem_no_maximo_80_caracteres()
    {
        Assert.True(P.LerNomeExibicao(new string('a', 80)).Ok);
        var r = P.LerNomeExibicao(new string('a', 81));
        Assert.False(r.Ok);
        Assert.Equal("Use até 80 caracteres.", r.Erro);
    }

    [Fact]
    public void Nome_efetivo_usa_o_legal_quando_nao_ha_exibicao()
    {
        Assert.Equal("Gabriel Malheiro", P.NomeEfetivo("Gabriel Malheiro", null));
        Assert.Equal("Gabi", P.NomeEfetivo("Gabriel Malheiro", " Gabi "));
    }

    [Fact]
    public void Campos_fora_do_perfil_sao_recusados()
    {
        Assert.Empty(P.CamposProibidos(["displayName", "avatar", "removeAvatar"]));
        Assert.Equal(["role", "email"], P.CamposProibidos(["displayName", "role", "email"]));
    }

    [Fact]
    public void Tipo_da_imagem_vem_dos_bytes()
    {
        Assert.Equal("image/png", P.TipoDaImagem([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0]));
        Assert.Equal("image/jpeg", P.TipoDaImagem([0xFF, 0xD8, 0xFF, 0xE0]));
        Assert.Equal("image/webp", P.TipoDaImagem("RIFF\0\0\0\0WEBPVP8 "u8));
        Assert.Null(P.TipoDaImagem("GIF89a"u8));
        Assert.Null(P.TipoDaImagem([]));
    }

    [Fact]
    public void Caminho_e_url_da_foto_seguem_a_versao_web()
    {
        var id = Guid.Parse("11111111-2222-3333-4444-555555555555");
        var caminho = P.CaminhoFoto(id, "image/png", DateTimeOffset.FromUnixTimeMilliseconds(1700000000000));
        Assert.Equal("11111111-2222-3333-4444-555555555555/avatar-1700000000000.png", caminho);
        var url = P.UrlPublica("https://x.supabase.co/", caminho);
        Assert.Equal("https://x.supabase.co/storage/v1/object/public/user-avatars/" + caminho, url);
        Assert.Equal(caminho, P.CaminhoDaUrl(url));
        Assert.Null(P.CaminhoDaUrl("https://outro.site/foto.png"));
        Assert.Null(P.CaminhoDaUrl(null));
    }

    [Theory]
    [InlineData("", "", "", null)]                       // em branco: não troca
    [InlineData("", "novasenha1", "novasenha1", "atual")]
    [InlineData("atual123", "curta", "curta", "nova")]
    [InlineData("atual123", "novasenha1", "outra", "confirmacao")]
    [InlineData("mesma1234", "mesma1234", "mesma1234", "nova")]
    [InlineData("atual123", "novasenha1", "novasenha1", null)]
    public void Validacao_da_troca_de_senha(string atual, string nova, string confirmacao, string? campoComErro)
    {
        Assert.Equal(campoComErro, P.ValidarTrocaDeSenha(atual, nova, confirmacao)?.Campo);
    }
}
