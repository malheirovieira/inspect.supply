using InspectSupply.Desktop.ViewModels;

namespace InspectSupply.Desktop.Tests;

public class LoginViewModelTests
{
    private sealed class Api
    {
        public List<(string Email, string Senha, bool Lembrar)> Logins { get; } = [];
        public List<string> Recuperacoes { get; } = [];
        public string? ErroLogin { get; set; }
        public Dictionary<string, string> Urls { get; } = [];

        public LoginViewModel Criar() => new(
            (email, senha, lembrar) => { Logins.Add((email, senha, lembrar)); return Task.FromResult(ErroLogin); },
            email => { Recuperacoes.Add(email); return Task.FromResult<string?>("Se o e-mail estiver cadastrado, enviamos o link."); },
            chave => Urls.GetValueOrDefault(chave));
    }

    [Fact]
    public async Task Sem_login_ou_senha_nao_chama_a_api()
    {
        var api = new Api();
        var vm = api.Criar();
        vm.Email = "maria@x.com";
        await vm.EntrarCommand.ExecuteAsync(null);
        Assert.Empty(api.Logins);
        Assert.Equal("Informe o login e a senha.", vm.Erro);
    }

    [Fact]
    public async Task Entra_com_email_sem_espacos_mantem_conectado_e_limpa_a_senha()
    {
        var api = new Api();
        var vm = api.Criar();
        var entrou = false;
        vm.Entrou += () => entrou = true;
        vm.Email = "  maria@x.com ";
        vm.Senha = "segredo";
        await vm.EntrarCommand.ExecuteAsync(null);
        Assert.Equal([("maria@x.com", "segredo", true)], api.Logins);
        Assert.True(entrou);
        Assert.Equal("", vm.Senha);
        Assert.False(vm.Ocupado);
    }

    [Fact]
    public async Task Erro_do_login_aparece_limpa_a_senha_e_volta_o_foco()
    {
        var api = new Api { ErroLogin = "E-mail ou senha incorretos." };
        var vm = api.Criar();
        var foco = false;
        var entrou = false;
        vm.PediuFocoSenha += () => foco = true;
        vm.Entrou += () => entrou = true;
        vm.Email = "maria@x.com";
        vm.Senha = "errada";
        await vm.EntrarCommand.ExecuteAsync(null);
        Assert.Equal("E-mail ou senha incorretos.", vm.Erro);
        Assert.Equal("", vm.Senha);
        Assert.True(foco);
        Assert.False(entrou);
    }

    [Fact]
    public void Olho_alterna_a_senha_e_a_dica()
    {
        var vm = new Api().Criar();
        Assert.Equal("Mostrar senha", vm.DicaOlho);
        vm.AlternarSenhaCommand.Execute(null);
        Assert.True(vm.SenhaVisivel);
        Assert.Equal("Ocultar senha", vm.DicaOlho);
    }

    [Fact]
    public async Task Esqueceu_a_senha_usa_o_email_do_login()
    {
        var api = new Api();
        var vm = api.Criar();
        await vm.EsqueciSenhaCommand.ExecuteAsync(null);
        Assert.Empty(api.Recuperacoes);
        Assert.Equal("Digite seu e-mail no campo Login para receber o link de redefinição.", vm.Erro);

        vm.Email = " maria@x.com ";
        await vm.EsqueciSenhaCommand.ExecuteAsync(null);
        Assert.Equal(["maria@x.com"], api.Recuperacoes);
        Assert.Null(vm.Erro);
        Assert.Equal("Se o e-mail estiver cadastrado, enviamos o link.", vm.Aviso);
    }

    [Fact]
    public void Links_sem_url_ficam_como_texto_e_com_url_abrem()
    {
        var api = new Api();
        api.Urls["Suporte:UrlTicket"] = " https://suporte.exemplo/ticket ";
        api.Urls["Links:Privacidade"] = "https://exemplo/privacidade";
        var vm = api.Criar();
        string? aberto = null;
        vm.PediuAbrirLink += url => aberto = url;

        Assert.False(vm.AbrirLinkCommand.CanExecute(vm.WhatsApp));
        Assert.True(vm.AbrirLinkCommand.CanExecute(vm.Ticket));
        vm.AbrirLinkCommand.Execute(vm.Ticket);
        Assert.Equal("https://suporte.exemplo/ticket", aberto);

        Assert.Equal(6, vm.Rodape.Count);
        Assert.Equal("https://exemplo/privacidade", vm.Rodape[1].Url);
        Assert.Null(vm.Rodape[5].Url);
    }
}
