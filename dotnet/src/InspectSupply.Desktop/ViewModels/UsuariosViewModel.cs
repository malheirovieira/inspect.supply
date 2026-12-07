using System.Collections.ObjectModel;
using System.Globalization;
using CommunityToolkit.Mvvm.ComponentModel;
using CommunityToolkit.Mvvm.Input;
using InspectSupply.Domain.Contracts;
using InspectSupply.Domain.Requisicoes;
using InspectSupply.Domain.Permissoes;
using Perm = InspectSupply.Domain.Permissoes.Permissoes;
using U = InspectSupply.Domain.Usuarios.Usuarios;

namespace InspectSupply.Desktop.ViewModels;

// ================= Cadastros › Usuários (pedido de 03/12/2026; só ADMIN) =================

// Linha da lista já formatada. Tom do selo: "ativo", "pendente" (falta o 1º acesso) ou "inativo".
public sealed class UsuarioLinhaView(UsuarioLinha linha)
{
    private static readonly CultureInfo Br = CultureInfo.GetCultureInfo("pt-BR");

    public UsuarioLinha Linha { get; } = linha;
    public Guid Id => Linha.Id;
    public string Nome => Linha.Nome;
    public string Email => Linha.Email;
    public string Grupo => U.Rotulo(Linha.Papel);
    public string Tom => !Linha.Ativo ? "inativo" : Linha.TrocarSenha ? "pendente" : "ativo";
    public string Situacao => !Linha.Ativo ? "Desativado" : Linha.TrocarSenha ? "Aguardando 1º acesso" : "Ativo";
    public string Permissoes => Linha.Papel == Roles.Admin
        ? "Todas (administrador)"
        : (Linha.Empresas == 0 && Linha.Setores == 0 ? "Nenhuma empresa ou setor" : $"{Contar(Linha.Empresas, "empresa", "empresas")} · {Contar(Linha.Setores, "setor", "setores")}")
          + (Linha.Ajustes > 0 ? $" · {Contar(Linha.Ajustes, "ajuste", "ajustes")}" : "");
    public string UltimoAcesso => Linha.UltimoAcesso is { } d ? d.ToLocalTime().ToString("dd/MM/yyyy HH:mm", Br) : "Nunca entrou";

    private static string Contar(int n, string um, string varios) => n == 1 ? $"1 {um}" : $"{n} {varios}";
}

// A aba da lista: busca, + (Incluir) e duplo clique/Enter para abrir a ficha.
public sealed partial class TelaUsuariosViewModel(TelaUsuariosViewModel.Api api) : ObservableObject, ITelaAtualizavel
{
    public sealed record Api(Func<string, Task<IReadOnlyList<UsuarioLinha>?>> Listar);

    public ObservableCollection<UsuarioLinhaView> Linhas { get; } = [];

    // Pede a janela de cadastro: null = usuário novo.
    public event Action<Guid?>? PediuCadastro;

    [ObservableProperty] private string _busca = "";
    [ObservableProperty] private UsuarioLinhaView? _selecionada;
    [ObservableProperty] private string _rodape = "";
    [ObservableProperty] private bool _vazio;
    [ObservableProperty] private string _tituloVazio = "";
    [ObservableProperty] private string _textoVazio = "";

    private bool _carregando;
    private bool _carregou;

    public void Atualizar() => _ = CarregarAsync();

    // A aba carrega na primeira vez que aparece; ao voltar para ela, mantém a lista (F5 recarrega).
    public Task AbriuAsync() => _carregou ? Task.CompletedTask : CarregarAsync();

    [RelayCommand]
    public async Task CarregarAsync()
    {
        if (_carregando) return;
        _carregando = true;
        Rodape = "Carregando...";
        try
        {
            var linhas = await api.Listar(Busca.Trim());
            if (linhas is null) { Rodape = "Não foi possível carregar os usuários."; return; }
            _carregou = true;
            var manter = Selecionada?.Id;
            Linhas.Clear();
            foreach (var l in linhas) Linhas.Add(new UsuarioLinhaView(l));
            Selecionada = Linhas.FirstOrDefault(l => l.Id == manter);
            Vazio = Linhas.Count == 0;
            (TituloVazio, TextoVazio) = Busca.Trim().Length > 0
                ? ("Nada encontrado", "Nenhum usuário com esse nome ou e-mail.")
                : ("Nenhum usuário", "Clique em + para cadastrar quem vai usar o SUPPLY.");
            var ativos = Linhas.Count(l => l.Linha.Ativo);
            Rodape = Linhas.Count == 0 ? "" : Linhas.Count == 1 ? "1 usuário." : $"{Linhas.Count} usuários, {ativos} ativo(s).";
        }
        finally { _carregando = false; }
    }

    [RelayCommand]
    private void Incluir() => PediuCadastro?.Invoke(null);

    [RelayCommand]
    private void Abrir(UsuarioLinhaView? linha)
    {
        if ((linha ?? Selecionada) is { } l) PediuCadastro?.Invoke(l.Id);
    }

    [RelayCommand]
    private Task LimparAsync()
    {
        Busca = "";
        return CarregarAsync();
    }
}

public sealed record PapelOpcao(string Valor, string Rotulo, string Dica);

// Uma empresa do grupo na aba Permissões, com as marcações da pessoa nela.
public sealed partial class PermissaoEmpresaLinha(OpcaoEmpresa empresa) : ObservableObject
{
    public Guid Id => empresa.Id;
    public string Codigo => empresa.Codigo?.ToString(CultureInfo.InvariantCulture) ?? "";
    public string Nome => empresa.Ativa ? empresa.Nome : $"{empresa.Nome} (inativa)";
    public string Sigla => empresa.Sigla;

    [ObservableProperty] private bool _pedir;
    [ObservableProperty] private bool _comprar;
    [ObservableProperty] private bool _receber;
    [ObservableProperty] private bool _diretoria;   // aprova a 2ª etapa das requisições da empresa (04/12/2026)

    public PermissaoEmpresa ParaGravar() => new(Id, Pedir, Comprar, Receber, Diretoria);
}

public sealed partial class PermissaoSetorLinha(OpcaoSetor setor) : ObservableObject
{
    public Guid Id => setor.Id;
    public string Nome => setor.Ativo ? setor.Nome : $"{setor.Nome} (inativo)";
    public string Empresas => setor.Empresas.Length > 0 ? setor.Empresas : "Nenhuma empresa ligada";

    [ObservableProperty] private bool _criar;
    [ObservableProperty] private bool _verSetor;
    [ObservableProperty] private bool _gestor;

    public PermissaoSetor ParaGravar() => new(Id, Criar, VerSetor, Gestor);
}

// ---- Grade de telas e ações (grupo como modelo, ajuste por usuário; decisões de 03/12/2026) ----

// Uma caixa da grade. Ajustada: difere do padrão do grupo (aparece em laranja).
public sealed partial class CelulaPermissao(string tela, string acao, Action mudou) : ObservableObject
{
    public string Tela { get; } = tela;
    public string Acao { get; } = acao;
    public string Chave => Perm.Chave(Tela, Acao);
    public string Nome => Domain.Permissoes.Acao.Rotulo(Acao);

    [ObservableProperty]
    [NotifyPropertyChangedFor(nameof(Ajustada))]
    private bool _marcada;

    [ObservableProperty]
    [NotifyPropertyChangedFor(nameof(Ajustada))]
    private bool _padrao;

    // Administrador: tudo marcado e travado.
    [ObservableProperty]
    [NotifyPropertyChangedFor(nameof(Ajustada))]
    private bool _travada;

    public bool Ajustada => !Travada && Marcada != Padrao;

    partial void OnMarcadaChanged(bool value) => mudou();
}

// Uma tela na grade: uma caixa por ação que existe nela (null = a ação não se aplica).
public sealed class TelaPermissaoLinha
{
    public TelaPermissaoLinha(TelaDePermissao tela, Action mudou)
    {
        Nome = tela.Nome;
        Detalhe = tela.Detalhe;
        Celulas = tela.Acoes.Select(a => new CelulaPermissao(tela.Chave, a, mudou)).ToList();
    }

    public string Nome { get; }
    public string? Detalhe { get; }
    public bool TemDetalhe => Detalhe is not null;
    public IReadOnlyList<CelulaPermissao> Celulas { get; }

    private CelulaPermissao? De(string acao) => Celulas.FirstOrDefault(c => c.Acao == acao);
    public CelulaPermissao? Consultar => De(Domain.Permissoes.Acao.Consultar);
    public CelulaPermissao? Incluir => De(Domain.Permissoes.Acao.Incluir);
    public CelulaPermissao? Alterar => De(Domain.Permissoes.Acao.Alterar);
    public CelulaPermissao? Excluir => De(Domain.Permissoes.Acao.Excluir);
    public CelulaPermissao? Cancelar => De(Domain.Permissoes.Acao.Cancelar);
    public CelulaPermissao? Aprovar => De(Domain.Permissoes.Acao.Aprovar);
}

public sealed record ModuloPermissoes(string Nome, IReadOnlyList<TelaPermissaoLinha> Telas);

// Linha da explicação do grupo: "Compras" — "Requisições (consultar, incluir...) · ...".
public sealed record LinhaGrupo(string Modulo, string Texto);

// Janela "Novo usuário" / "Dados do usuário": seções Dados e Permissões à esquerda. Ao
// cadastrar (ou gerar nova senha), mostra a senha temporária uma única vez antes de fechar.
public sealed partial class CadastroUsuarioViewModel : ObservableObject
{
    public const string SecaoDados = "dados";
    public const string SecaoTelas = "telas";
    public const string SecaoPermissoes = "permissoes";

    public sealed record Api(
        Func<Task<UsuarioFicha?>> Carregar,
        Func<UsuarioDados, Task<UsuarioSalvo>> Salvar,
        Func<Task<UsuarioSalvo>> NovaSenha,
        Func<SenhaUsuarioRequest, Task<UsuarioSalvo>>? DefinirSenha = null);

    private readonly Api _api;
    private bool _ativoGravado = true;
    private bool _preenchendo;

    public CadastroUsuarioViewModel(Guid? id, Api api)
    {
        Id = id;
        _api = api;
        _papel = Papeis[^1];
        ModulosPermissao = Perm.Telas.GroupBy(t => t.Modulo)
            .Select(m => new ModuloPermissoes(m.Key, m.Select(t => new TelaPermissaoLinha(t, AtualizarAjustes)).ToList()))
            .ToList();
        AplicarGrupo(redefinir: true);
    }

    // ---- Telas e ações ----

    public IReadOnlyList<ModuloPermissoes> ModulosPermissao { get; }
    private IEnumerable<CelulaPermissao> Celulas => ModulosPermissao.SelectMany(m => m.Telas).SelectMany(t => t.Celulas);

    [ObservableProperty] private IReadOnlyList<LinhaGrupo> _descricaoGrupo = [];
    [ObservableProperty] private int _ajustes;

    public string TextoAjustes => EhAdministrador
        ? "Administrador tem todas as telas e ações; as caixas ficam travadas."
        : Ajustes == 0 ? "Igual ao padrão do grupo."
        : Ajustes == 1 ? "1 ajuste em relação ao grupo (caixa com fundo laranja)." : $"{Ajustes} ajustes em relação ao grupo (caixas com fundo laranja).";

    partial void OnAjustesChanged(int value) => OnPropertyChanged(nameof(TextoAjustes));

    // Troca de grupo: as caixas voltam ao padrão do novo grupo (o que estava ajustado se perde).
    partial void OnPapelChanged(PapelOpcao value) => AplicarGrupo(redefinir: !_preenchendo);

    private void AplicarGrupo(bool redefinir)
    {
        var padrao = Perm.Padrao(Papel.Valor);
        var admin = EhAdministrador;
        foreach (var c in Celulas)
        {
            c.Padrao = padrao.Contains(c.Chave);
            c.Travada = admin;
            if (redefinir || admin) c.Marcada = admin || c.Padrao;
        }
        DescricaoGrupo = Perm.Descrever(Papel.Valor).Select(l => new LinhaGrupo(l.Modulo, l.Texto)).ToList();
        AtualizarAjustes();
        OnPropertyChanged(nameof(TextoAjustes));
    }

    private void AtualizarAjustes() => Ajustes = Celulas.Count(c => c.Ajustada);

    [RelayCommand]
    private void RestaurarGrupo() => AplicarGrupo(redefinir: true);

    public Guid? Id { get; }
    public bool Novo => Id is null;
    public string Chave => Id?.ToString() ?? "novo";
    public string Titulo => Novo ? "Novo usuário" : "Dados do usuário";
    public string Subtitulo => Novo
        ? "O SUPPLY cria o acesso com uma senha temporária, mostrada uma única vez. No primeiro acesso a pessoa troca a senha."
        : "O e-mail é o login e não muda. Desativar bloqueia a entrada no SUPPLY; os registros da pessoa continuam.";
    public string TextoSalvar => Novo ? "Cadastrar usuário" : "Salvar alterações";

    public IReadOnlyList<PapelOpcao> Papeis { get; } = U.Papeis.Select(p => new PapelOpcao(p, U.Rotulo(p), U.Dicas[p])).ToList();

    public ObservableCollection<PermissaoEmpresaLinha> Empresas { get; } = [];
    public ObservableCollection<PermissaoSetorLinha> Setores { get; } = [];

    public event Action? Fechou;
    public event Action? Salvou;

    // Copiar a senha fica com a janela (área de transferência do Windows).
    public Action<string> Copiar { get; set; } = _ => { };

    [ObservableProperty]
    [NotifyPropertyChangedFor(nameof(EmDados), nameof(EmTelas), nameof(EmPermissoes))]
    private string _secao = SecaoDados;

    public bool EmDados => Secao == SecaoDados;
    public bool EmTelas => Secao == SecaoTelas;
    public bool EmPermissoes => Secao == SecaoPermissoes;

    [RelayCommand]
    private void IrPara(string? secao) => Secao = secao is SecaoTelas or SecaoPermissoes ? secao : SecaoDados;

    [ObservableProperty] private string _nome = "";
    [ObservableProperty] private string _email = "";

    [ObservableProperty]
    [NotifyPropertyChangedFor(nameof(EhAdministrador))]
    private PapelOpcao _papel;

    [ObservableProperty] private bool _ativo = true;
    [ObservableProperty] private bool _euMesmo;
    [ObservableProperty] private string _ultimoAcesso = "";

    public bool EhAdministrador => Papel.Valor == Roles.Admin;
    public bool SemEmpresas => Empresas.Count == 0;
    public bool SemSetores => Setores.Count == 0;
    // A própria pessoa não se desativa nem gera senha para si (usa o Meu perfil).
    public bool PodeDesativar => !Novo && !EuMesmo;
    public bool PodeGerarSenha => !Novo && !EuMesmo && _ativoGravado;

    [ObservableProperty] private string? _erro;
    [ObservableProperty] private ErrosCampos _erros = ErrosCampos.Nenhum;
    [ObservableProperty] private bool _carregando = true;

    [ObservableProperty]
    [NotifyCanExecuteChangedFor(nameof(SalvarCommand), nameof(GerarSenhaCommand), nameof(SalvarSenhaCommand))]
    private bool _salvando;

    // Pergunta "Gerar nova senha?" dentro da própria janela.
    [ObservableProperty] private bool _confirmandoSenha;

    // Senha temporária à vista (uma vez): a janela troca o formulário pelo aviso com Copiar.
    [ObservableProperty]
    [NotifyPropertyChangedFor(nameof(MostrandoSenha))]
    private string? _senhaTemporaria;

    [ObservableProperty] private string _avisoSenha = "";
    [ObservableProperty] private bool _copiou;

    public bool MostrandoSenha => SenhaTemporaria is not null;

    public async Task CarregarAsync()
    {
        Carregando = true;
        var ficha = await _api.Carregar();
        Carregando = false;
        if (ficha is null || (!Novo && ficha.Dados is null)) { Erro = "Não foi possível carregar os dados do usuário."; return; }

        Empresas.Clear();
        Setores.Clear();
        foreach (var e in ficha.Empresas) Empresas.Add(new PermissaoEmpresaLinha(e));
        foreach (var s in ficha.Setores) Setores.Add(new PermissaoSetorLinha(s));
        OnPropertyChanged(nameof(SemEmpresas));
        OnPropertyChanged(nameof(SemSetores));

        EuMesmo = ficha.EuMesmo;
        if (ficha.Dados is { } d)
        {
            Nome = d.Nome;
            Email = d.Email;
            _preenchendo = true;
            try { Papel = Papeis.FirstOrDefault(p => p.Valor == d.Papel) ?? Papeis[^1]; }
            finally { _preenchendo = false; }
            // Telas marcadas: as que valem para a pessoa hoje (grupo + ajustes).
            var marcadas = d.Telas is { } t ? t.ToHashSet() : Perm.Padrao(d.Papel);
            foreach (var c in Celulas) c.Marcada = EhAdministrador || marcadas.Contains(c.Chave);
            AtualizarAjustes();
            Ativo = _ativoGravado = d.Ativo;
            UltimoAcesso = ficha.UltimoAcesso is { } u ? $"Último acesso em {u.ToLocalTime():dd/MM/yyyy HH:mm}." : "Ainda não entrou no SUPPLY.";
            foreach (var p in d.Empresas)
                if (Empresas.FirstOrDefault(e => e.Id == p.EmpresaId) is { } linha) (linha.Pedir, linha.Comprar, linha.Receber, linha.Diretoria) = (p.Pedir, p.Comprar, p.Receber, p.Diretoria);
            foreach (var p in d.Setores)
                if (Setores.FirstOrDefault(s => s.Id == p.SetorId) is { } linha)
                    (linha.Criar, linha.VerSetor, linha.Gestor) = (p.Criar, p.VerSetor, p.Gestor);
        }
        OnPropertyChanged(nameof(PodeDesativar));
        OnPropertyChanged(nameof(PodeGerarSenha));
    }

    public UsuarioDados Dados() => new(Nome, Email, Papel.Valor, Ativo,
        Empresas.Select(e => e.ParaGravar()).ToList(), Setores.Select(s => s.ParaGravar()).ToList(),
        EhAdministrador ? null : Celulas.Where(c => c.Marcada).Select(c => c.Chave).ToList());

    private bool Livre() => !Salvando;

    [RelayCommand(CanExecute = nameof(Livre))]
    private async Task SalvarAsync()
    {
        Erro = null;
        var lido = U.Validar(Dados());
        Erros = new ErrosCampos(lido.Erros);
        if (!lido.Ok) { Erro = "Confira os campos destacados."; Secao = SecaoDados; return; }

        Salvando = true;
        UsuarioSalvo r;
        try { r = await _api.Salvar(lido.Valor!); }
        finally { Salvando = false; }
        if (!r.Ok)
        {
            Erros = new ErrosCampos(r.Errors);
            Erro = r.Message ?? "Não foi possível salvar.";
            if (Erros.Count > 0) Secao = SecaoDados;
            return;
        }
        Salvou?.Invoke();
        if (r.SenhaTemporaria is { } senha)
        {
            AvisoSenha = $"Acesso criado para {lido.Valor!.Nome}. Entregue o login ({lido.Valor.Email}) e a senha abaixo; no primeiro acesso, o SUPPLY pede uma senha nova.";
            SenhaTemporaria = senha;
            return;
        }
        Fechou?.Invoke();
    }

    // ---- Alterar a senha (o administrador digita; decisão de 03/12/2026) ----

    [ObservableProperty] private bool _alterandoSenha;
    [ObservableProperty] private string _novaSenha = "";
    [ObservableProperty] private string _confirmacaoSenha = "";
    [ObservableProperty] private bool _exigirTroca = true;
    [ObservableProperty] private string? _erroSenha;
    [ObservableProperty] private string? _avisoAcesso;

    [RelayCommand]
    private void AbrirAlterarSenha()
    {
        ConfirmandoSenha = false;
        (NovaSenha, ConfirmacaoSenha, ExigirTroca, ErroSenha, AvisoAcesso) = ("", "", true, null, null);
        AlterandoSenha = true;
    }

    [RelayCommand]
    private void CancelarAlterarSenha()
    {
        AlterandoSenha = false;
        (NovaSenha, ConfirmacaoSenha, ErroSenha) = ("", "", null);
    }

    [RelayCommand(CanExecute = nameof(Livre))]
    private async Task SalvarSenhaAsync()
    {
        if (U.ValidarSenha(NovaSenha, ConfirmacaoSenha) is { } erro) { ErroSenha = erro.Mensagem; return; }
        if (_api.DefinirSenha is null) return;
        ErroSenha = null;
        Salvando = true;
        UsuarioSalvo r;
        try { r = await _api.DefinirSenha(new SenhaUsuarioRequest(NovaSenha, ExigirTroca)); }
        finally { Salvando = false; }
        if (!r.Ok) { ErroSenha = r.Message ?? "Não foi possível alterar a senha."; return; }
        AlterandoSenha = false;
        (NovaSenha, ConfirmacaoSenha) = ("", "");
        AvisoAcesso = r.Message ?? "Senha alterada.";
        Salvou?.Invoke();
    }

    [RelayCommand]
    private void PedirSenha()
    {
        AlterandoSenha = false;
        ConfirmandoSenha = true;
    }

    [RelayCommand]
    private void CancelarSenha() => ConfirmandoSenha = false;

    [RelayCommand(CanExecute = nameof(Livre))]
    private async Task GerarSenhaAsync()
    {
        ConfirmandoSenha = false;
        Erro = null;
        Salvando = true;
        UsuarioSalvo r;
        try { r = await _api.NovaSenha(); }
        finally { Salvando = false; }
        if (!r.Ok || r.SenhaTemporaria is null) { Erro = r.Message ?? "Não foi possível gerar a senha."; return; }
        Salvou?.Invoke();
        AvisoSenha = $"Nova senha de {Nome}. A senha anterior deixou de valer; no próximo acesso, o SUPPLY pede uma senha nova.";
        SenhaTemporaria = r.SenhaTemporaria;
    }

    [RelayCommand]
    private void CopiarSenha()
    {
        if (SenhaTemporaria is not { } senha) return;
        Copiar(senha);
        Copiou = true;
    }

    // Depois de ver a senha: no cadastro novo a janela fecha; na nova senha, volta ao formulário.
    [RelayCommand]
    private void ConcluirSenha()
    {
        if (Novo) { Fechou?.Invoke(); return; }
        SenhaTemporaria = null;
        Copiou = false;
    }

    [RelayCommand]
    private void Fechar() => Fechou?.Invoke();
}
