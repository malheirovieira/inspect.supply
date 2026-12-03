using InspectSupply.Domain.Contracts;
using InspectSupply.Domain.Requisicoes;
using U = InspectSupply.Domain.Usuarios.Usuarios;

namespace InspectSupply.Domain.Tests;

// Cadastros › Usuários (pedido de 03/12/2026).
public class UsuariosTests
{
    private static readonly Guid Eu = Guid.NewGuid(), Outro = Guid.NewGuid();
    private static readonly Guid Eng = Guid.NewGuid(), Bag = Guid.NewGuid(), Ti = Guid.NewGuid();

    private static UsuarioDados Dados(string nome = "Maria  da   Silva", string email = " Maria@EngeBag.com.br ", string papel = Roles.Buyer) =>
        new(nome, email, papel, true, [], []);

    [Fact]
    public void Valida_e_limpa_nome_email_e_papel()
    {
        var r = U.Validar(Dados());
        Assert.True(r.Ok);
        Assert.Equal("Maria da Silva", r.Valor!.Nome);
        Assert.Equal("maria@engebag.com.br", r.Valor.Email);
    }

    [Fact]
    public void Recusa_nome_curto_email_invalido_e_papel_desconhecido()
    {
        var r = U.Validar(Dados(nome: "Al", email: "maria@", papel: "CHEFE"));
        Assert.False(r.Ok);
        Assert.Equal(["email", "nome", "papel"], r.Erros.Keys.Order());
    }

    [Fact]
    public void Permissoes_sem_marcacao_ou_repetidas_nao_sao_gravadas()
    {
        var r = U.Validar(Dados() with
        {
            Empresas = [new(Eng, true, false, false), new(Eng, false, true, false), new(Bag, false, false, false), new(Guid.Empty, true, true, true)],
            Setores = [new(Ti, false, false, true, false), new(Ti, true, true, true, true), new(Guid.NewGuid(), false, false, false, false)],
        });
        var empresa = Assert.Single(r.Valor!.Empresas);
        Assert.Equal(new PermissaoEmpresa(Eng, true, false, false), empresa);
        var setor = Assert.Single(r.Valor.Setores);
        Assert.True(setor.Gestor);
        Assert.False(setor.Criar);
    }

    [Theory]
    [InlineData(true, Roles.Admin, true, Roles.Admin, false, 3, "Você não pode desativar o seu próprio acesso.")]
    [InlineData(true, Roles.Admin, true, Roles.Buyer, true, 3, "Você não pode tirar o seu próprio papel de administrador.")]
    [InlineData(false, Roles.Admin, true, Roles.Requester, true, 1, "A conta precisa de ao menos um administrador ativo.")]
    [InlineData(false, Roles.Admin, true, Roles.Admin, false, 1, "A conta precisa de ao menos um administrador ativo.")]
    public void Travas_de_acesso(bool euMesmo, string papelAtual, bool ativoAtual, string papelNovo, bool ativoNovo, int admins, string erro) =>
        Assert.Equal(erro, U.ErroMudancaAcesso(Eu, euMesmo ? Eu : Outro, papelAtual, ativoAtual, papelNovo, ativoNovo, admins));

    [Theory]
    [InlineData(false, Roles.Admin, true, Roles.Buyer, true, 2)]       // há outro administrador
    [InlineData(false, Roles.Buyer, true, Roles.Buyer, false, 1)]      // desativar quem não é administrador
    [InlineData(true, Roles.Admin, true, Roles.Admin, true, 1)]        // o único administrador muda só o nome
    [InlineData(false, Roles.Admin, false, Roles.Buyer, false, 1)]     // administrador já desativado não conta
    public void Mudancas_permitidas(bool euMesmo, string papelAtual, bool ativoAtual, string papelNovo, bool ativoNovo, int admins) =>
        Assert.Null(U.ErroMudancaAcesso(Eu, euMesmo ? Eu : Outro, papelAtual, ativoAtual, papelNovo, ativoNovo, admins));

    [Fact]
    public void Senha_temporaria_tem_prefixo_e_12_caracteres_sem_os_que_confundem()
    {
        var senha = U.SenhaTemporaria(Enumerable.Range(0, 12).Select(i => (byte)(i * 37)).ToArray());
        Assert.StartsWith("Sp-", senha);
        Assert.Equal(15, senha.Length);
        Assert.DoesNotContain(senha[3..], c => "0O1lI".Contains(c));
        Assert.Throws<ArgumentException>(() => U.SenhaTemporaria(new byte[5]));
    }
}
