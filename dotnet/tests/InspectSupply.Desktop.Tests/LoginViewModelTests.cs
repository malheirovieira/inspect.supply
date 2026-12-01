using InspectSupply.Desktop.ViewModels;

namespace InspectSupply.Desktop.Tests;

public class LoginViewModelTests
{
    private sealed class Api
    {
        public List<(string Email, string Senha, bool Lembrar)> Logins { get; } = [];
        public List<string> Recuperacoes { get; } = [];
        public string? ErroLogin { get; set; }

        public LoginViewModel Criar(string? urlSuporte = null) => new(
            (email, senha, lembrar) => { Logins.Add((email, senha, lembrar)); return Task.FromResult(ErroLogin); },
            email => { Recuperacoes.Add(email); return Task.FromResult<string?>("Se o e-mail existir, enviamos o link."); },
            urlSuporte);
    }

    [Fact]
    public async Task Sem_usuario_ou_senha_nao_chama_a_api()
    {
        var api = new Api();
        var vm = api.Criar();
        vm.Email = "maria@x.com";
        await vm.EntrarCommand.ExecuteAsync(null);
        Assert.Empty(api.Logins);
        Assert.Equal("Informe o usuário ou e-mail e a senha.", vm.Erro);
    }

    [Fact]
    public async Task Entra_com_email_sem_espacos_e_limpa_a_senha()
    {
        var api = new Api();
        var vm = api.Criar();
        var entrou = false;
        vm.Entrou += () => entrou = true;
        vm.Email = "  maria@x.com ";
        vm.Senha = "segredo";
        vm.Lembrar = true;
        await vm.EntrarCommand.ExecuteAsync(null);
        Assert.Equal([("maria@x.com", "segredo", true)], api.Logins);
        Assert.True(entrou);
        Assert.Equal("", vm.Senha);
        Assert.False(vm.Entrando);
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
        Assert.Equal("Entrar", vm.TextoEntrar);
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
    public void Cancelar_fecha_no_login_e_volta_na_recuperacao()
    {
        var vm = new Api().Criar();
        var fechou = 0;
        vm.PediuFechar += () => fechou++;

        vm.EsqueciSenhaCommand.Execute(null);
        Assert.True(vm.Recuperando);
        Assert.Equal("Voltar", vm.TextoCancelar);
        Assert.Equal("Insira seu E-mail", vm.RotuloEmail);
        Assert.Equal("Recuperar senha", vm.Saudacao);

        vm.CancelarCommand.Execute(null);
        Assert.False(vm.Recuperando);
        Assert.Equal(0, fechou);
        Assert.Equal("Cancelar", vm.TextoCancelar);

        vm.CancelarCommand.Execute(null);
        Assert.Equal(1, fechou);
    }

    [Fact]
    public async Task Recuperacao_exige_email_valido_e_mostra_o_aviso_da_api()
    {
        var api = new Api();
        var vm = api.Criar();
        vm.EsqueciSenhaCommand.Execute(null);
        vm.Email = "maria";
        await vm.EnviarLinkCommand.ExecuteAsync(null);
        Assert.Empty(api.Recuperacoes);
        Assert.Equal("Informe um e-mail válido.", vm.Erro);

        vm.Email = " maria@x.com ";
        await vm.EnviarLinkCommand.ExecuteAsync(null);
        Assert.Equal(["maria@x.com"], api.Recuperacoes);
        Assert.Null(vm.Erro);
        Assert.Equal("Se o e-mail existir, enviamos o link.", vm.Aviso);
    }

    [Fact]
    public void Suporte_abre_o_link_configurado_ou_mostra_o_aviso()
    {
        var comLink = new Api().Criar(" https://suporte.exemplo/ ");
        string? aberto = null;
        comLink.PediuAbrirLink += url => aberto = url;
        comLink.SuporteCommand.Execute(null);
        Assert.Equal("https://suporte.exemplo/", aberto);

        var semLink = new Api().Criar();
        semLink.SuporteCommand.Execute(null);
        Assert.Equal(LoginViewModel.MensagemSemSuporte, semLink.Aviso);
    }
}
