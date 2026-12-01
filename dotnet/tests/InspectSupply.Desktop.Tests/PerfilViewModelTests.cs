using InspectSupply.Desktop.ViewModels;
using InspectSupply.Domain.Contracts;

namespace InspectSupply.Desktop.Tests;

public class PerfilViewModelTests
{
    private static readonly byte[] Png = [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 1, 2, 3];

    private sealed class Api
    {
        public List<(string Nome, bool TemFoto, bool Remover)> Perfis { get; } = [];
        public List<(string Nova, string Atual)> Senhas { get; } = [];
        public string? ErroSenha { get; set; }
        public FotoEscolhida? Foto { get; set; }

        public PerfilViewModel Criar(string? avatar = null, IReadOnlyList<string>? setores = null) => new(
            new MeResponse(Guid.NewGuid(), Guid.NewGuid(), "EngeBag", "BUYER", "Maria Souza", "Maria Souza", "maria@x.com", avatar, false, true, false, true, false, setores),
            (nome, foto, remover) => { Perfis.Add((nome, foto is not null, remover)); return Task.FromResult(new ProfileResult(true, null, nome.Length > 0 ? nome : "Maria Souza", null)); },
            (nova, atual) => { Senhas.Add((nova, atual)); return Task.FromResult(ErroSenha); },
            () => Foto);
    }

    [Fact]
    public void Mostra_setor_e_perfil_de_acesso()
    {
        var vm = new Api().Criar(setores: ["Expedição"]);
        Assert.Equal("Maria Souza · Expedição", vm.Subtitulo);
        Assert.Equal("Perfil: Comprador", vm.SeloPerfil);
        Assert.Equal("Expedição · Comprador", vm.SetorEPerfil);
    }

    [Fact]
    public async Task Sem_mudancas_fecha_sem_chamar_a_api()
    {
        var api = new Api();
        var vm = api.Criar();
        var fechou = false;
        vm.Fechou += () => fechou = true;
        await vm.SalvarCommand.ExecuteAsync(null);
        Assert.True(fechou);
        Assert.Empty(api.Perfis);
        Assert.Empty(api.Senhas);
    }

    [Fact]
    public async Task Salva_nome_e_avisa_o_shell()
    {
        var api = new Api();
        var vm = api.Criar();
        ProfileResult? salvo = null;
        vm.Salvou += r => salvo = r;
        vm.Nome = "  Maria  S. ";
        await vm.SalvarCommand.ExecuteAsync(null);
        Assert.Equal(("Maria S.", false, false), Assert.Single(api.Perfis));
        Assert.Equal("Maria S.", salvo?.DisplayName);
    }

    [Fact]
    public async Task Foto_invalida_ou_grande_e_recusada_antes_de_enviar()
    {
        var api = new Api { Foto = new FotoEscolhida("GIF89a"u8.ToArray(), "a.gif") };
        var vm = api.Criar();
        vm.EnviarFotoCommand.Execute(null);
        Assert.Equal("Use uma imagem PNG, JPG ou WEBP.", vm.ErroFoto);
        Assert.False(vm.TemFoto);

        api.Foto = new FotoEscolhida(new byte[2 * 1024 * 1024 + 1], "grande.png");
        vm.EnviarFotoCommand.Execute(null);
        Assert.Equal("A foto precisa ter até 2 MB.", vm.ErroFoto);
    }

    [Fact]
    public async Task Envia_e_remove_foto()
    {
        var api = new Api { Foto = new FotoEscolhida(Png, "eu.png") };
        var vm = api.Criar(avatar: "https://x/foto.png");
        vm.EnviarFotoCommand.Execute(null);
        Assert.True(vm.TemFoto);
        await vm.SalvarCommand.ExecuteAsync(null);
        Assert.Equal(("Maria Souza", true, false), api.Perfis[^1]);

        var vm2 = api.Criar(avatar: "https://x/foto.png");
        vm2.RemoverFotoCommand.Execute(null);
        Assert.False(vm2.TemFoto);
        await vm2.SalvarCommand.ExecuteAsync(null);
        Assert.Equal(("Maria Souza", false, true), api.Perfis[^1]);
    }

    [Fact]
    public async Task Troca_de_senha_valida_antes_e_mostra_erro_da_api()
    {
        var api = new Api();
        var vm = api.Criar();
        vm.NovaSenha = "novasenha1";
        vm.ConfirmacaoSenha = "novasenha1";
        await vm.SalvarCommand.ExecuteAsync(null);
        Assert.Equal("Informe a senha atual.", vm.ErroSenhaAtual);
        Assert.Empty(api.Senhas);

        api.ErroSenha = "Senha atual incorreta.";
        vm.SenhaAtual = "errada123";
        var fechou = false;
        vm.Fechou += () => fechou = true;
        await vm.SalvarCommand.ExecuteAsync(null);
        Assert.Equal(("novasenha1", "errada123"), Assert.Single(api.Senhas));
        Assert.Equal("Senha atual incorreta.", vm.ErroSenhaAtual);
        Assert.False(fechou);

        api.ErroSenha = null;
        await vm.SalvarCommand.ExecuteAsync(null);
        Assert.True(fechou);
    }
}
