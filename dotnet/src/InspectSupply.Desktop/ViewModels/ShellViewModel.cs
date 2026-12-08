using System.Collections.ObjectModel;
using System.Reflection;
using System.Text.RegularExpressions;
using CommunityToolkit.Mvvm.ComponentModel;
using CommunityToolkit.Mvvm.Input;
using InspectSupply.Desktop.Navegacao;
using InspectSupply.Desktop.Services;
using InspectSupply.Desktop.Views;
using InspectSupply.Domain.Contracts;
using InspectSupply.Domain.Permissoes;

namespace InspectSupply.Desktop.ViewModels;

// Janela principal: barra de título, barra de módulos, área de trabalho, avisos e rodapé
// (docs/design/ESPECIFICACAO-UI.md, seção 2). Abrir janelas do Windows (ficha da
// requisição, troca de senha) fica com a View, pelos eventos abaixo.
public sealed partial class ShellViewModel : ObservableObject
{
    public const string Inicio = "inicio";
    public const string Agenda = "agenda";

    private readonly ApiClient _api;
    private CancellationTokenSource? _avisoTimer;

    public ShellViewModel(ApiClient api)
    {
        _api = api;
        var me = api.Me ?? throw new InvalidOperationException("Sem sessão.");
        _nomeUsuario = me.DisplayName;
        _foto = me.AvatarUrl;
        EmpresaMenu = CriarMenuEmpresa(me.CompanyName);
        Versao = $"Versão {VersaoDoApp()}";

        Modulos = CatalogoTelas.Modulos.Select(m => new ModuloMenuViewModel(m, Permitida, AbrirTela)).ToList();
        // Permissões mudaram (o administrador salvou um usuário ou setor): o menu acompanha na hora.
        api.MeMudou += AplicarSessao;
        Faixa = new FaixaViewModel(Modulos);
        Pesquisa = CriarPesquisa();

        // Ações rápidas: telas de uso diário e as recentes (reabrem pelo id da aba).
        _reabrir[Agenda] = AbrirAgenda;
        foreach (var item in Modulos.SelectMany(m => m.Itens))
            _reabrir[$"{item.Modulo.Id}/{item.Nome}"] = () => { if (item.AbrirCommand.CanExecute(null)) item.AbrirCommand.Execute(null); };
        var compras = Modulos[0];
        AcoesAbrir = [.. new[] { CatalogoTelas.Requisicoes, "Cotação", "Pedido de compra" }
            .Select(nome => $"{compras.Id}/{nome}")
            .Select(id => new AcaoRapida(id, id[(compras.Id.Length + 1)..], compras.Nome, compras.Icone, _reabrir[id])),
            new AcaoRapida(Agenda, "Agenda", "Agenda", "Icone.Agenda", AbrirAgenda)];

        Abas = new GerenciadorAbas(ConfirmarFechamentoAsync);
        Abas.Aviso += MostrarAviso;
        Abas.PropertyChanged += (_, e) =>
        {
            if (e.PropertyName != nameof(GerenciadorAbas.Ativa)) return;
            ModuloAtivo = Abas.Ativa?.ModuloId ?? Inicio;
            AvisoTexto = null;
            if (Abas.Ativa is { } aba) LembrarRecente(aba);
        };
    }

    // ---- Permissões ao vivo (pedido de 08/12/2026) ----

    // O menu mostra o que a pessoa pode abrir; a API confere tudo de novo em cada ação.
    // Grupo + ajustes do usuário (Cadastros › Usuários): sem "Consultar", a tela fica sem acesso.
    // Lê sempre o /me mais recente.
    private bool Permitida(TelaCatalogo tela) => _api.Me is { } me
        && (tela.Chave is not { } chave || me.Pode(chave, Domain.Permissoes.Acao.Consultar)) && tela switch
        {
            { Lista: ListMode.Approvals } => me.IsApprover,
            { Lista: ListMode.PurchaseQueue } => me.IsBuyer,
            { Lista: ListMode.ReceiptQueue } => me.IsReceiver,
            { Propria: TelaPropria.Usuarios or TelaPropria.Setores } => me.Role == Domain.Requisicoes.Roles.Admin,
            _ => true,
        };

    private void AplicarSessao()
    {
        if (_api.Me is not { } me) return;
        NomeUsuario = me.DisplayName;
        Foto = me.AvatarUrl;
        foreach (var modulo in Modulos) modulo.AplicarPermissoes(Permitida);
    }

    // Busca as permissões de novo: a cada 30 segundos, quando a janela volta ao foco
    // e logo depois de salvar um usuário, setor ou empresa.
    public Task AtualizarPermissoesAsync(bool ja = false) => _api.AtualizarMeAsync(ja);

    public async Task VigiarPermissoesAsync(CancellationToken cancelar)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromSeconds(30));
        try
        {
            while (await timer.WaitForNextTickAsync(cancelar)) await AtualizarPermissoesAsync();
        }
        catch (OperationCanceledException) { }
    }

    // Janela principal fechada (saiu da conta): para de ouvir a sessão.
    public void Encerrar() => _api.MeMudou -= AplicarSessao;

    // ---- Ações rápidas e telas recentes ----

    public const int MaxRecentes = 8;
    private readonly Dictionary<string, Action> _reabrir = [];

    public IReadOnlyList<AcaoRapida> AcoesAbrir { get; }
    public ObservableCollection<AcaoRapida> Recentes { get; } = [];
    public bool SemRecentes => Recentes.Count == 0;

    private void LembrarRecente(AbaViewModel aba)
    {
        if (!_reabrir.TryGetValue(aba.Id, out var abrir)) return;
        if (Recentes.FirstOrDefault(r => r.Id == aba.Id) is { } existente) Recentes.Remove(existente);
        Recentes.Insert(0, new AcaoRapida(aba.Id, aba.Titulo, aba.ModuloNome ?? "", aba.Icone, abrir));
        while (Recentes.Count > MaxRecentes) Recentes.RemoveAt(Recentes.Count - 1);
        OnPropertyChanged(nameof(SemRecentes));
    }

    // ---- Barra lateral (Ações rápidas e Ajuda): um painel aberto por vez ----

    public const string PainelAcoes = "acoes";
    public const string PainelAjuda = "ajuda";

    [ObservableProperty]
    [NotifyPropertyChangedFor(nameof(AcoesAberto), nameof(AjudaAberto), nameof(PainelAberto))]
    private string? _painelLateral;

    public bool AcoesAberto => PainelLateral == PainelAcoes;
    public bool AjudaAberto => PainelLateral == PainelAjuda;
    public bool PainelAberto => PainelLateral is not null;

    [RelayCommand]
    private void AlternarPainel(string? painel) => PainelLateral = PainelLateral == painel ? null : painel;

    [RelayCommand]
    private void FecharPainel() => PainelLateral = null;

    // ---- Faixa de ícones (estilo TOTVS RM) ----

    public FaixaViewModel Faixa { get; }

    // Telas do catálogo (mais Início e Agenda) e as requisições da API.
    private PesquisaViewModel CriarPesquisa()
    {
        var inicio = PesquisaViewModel.Tela("Início", "Tela inicial", "", "Icone.Inicio", AbrirInicio);
        var agenda = PesquisaViewModel.Tela("Agenda", "Carregamentos e descargas", CatalogoTelas.AgendaDescricao, "Icone.Agenda", AbrirAgenda);
        var telas = new List<ResultadoPesquisa> { inicio, agenda };
        var porNome = new Dictionary<string, ResultadoPesquisa>();
        foreach (var item in Modulos.SelectMany(m => m.Itens))
        {
            var detalhe = item.Selo is { } selo ? $"{item.Modulo.Nome} · {selo.ToLowerInvariant()}" : item.Modulo.Nome;
            var tela = PesquisaViewModel.Tela(item.Nome, detalhe, item.Descricao, item.Modulo.Icone,
                () => { if (item.AbrirCommand.CanExecute(null)) item.AbrirCommand.Execute(null); });
            telas.Add(tela);
            porNome[item.Nome] = tela;
        }
        var sugestoes = new[] { agenda, porNome[CatalogoTelas.Requisicoes], porNome["Pedido de compra"], porNome[CatalogoTelas.AprovacaoPedidos] };

        async Task<IReadOnlyList<ResultadoPesquisa>> BuscarRequisicoes(string termo, CancellationToken cancelar)
        {
            var linhas = await _api.GetAsync<List<RequisitionRow>>($"/requisicoes?q={Uri.EscapeDataString(termo)}") ?? [];
            cancelar.ThrowIfCancellationRequested();
            return linhas.Select(l => PesquisaViewModel.Requisicao(l, () => PediuRequisicao?.Invoke(l.Id))).ToList();
        }

        return new PesquisaViewModel(telas, sugestoes, BuscarRequisicoes);
    }

    // ---- Botão da empresa (razão social no topo, menu com dados, troca e grupo) ----

    public EmpresaMenuViewModel EmpresaMenu { get; }

    // Janela "Dados da empresa" / "Grupo empresarial": janela própria do Windows (a View abre).
    public event Action<CadastroEmpresaViewModel>? PediuJanelaCadastro;

    private EmpresaMenuViewModel CriarMenuEmpresa(string grupo)
    {
        var menu = new EmpresaMenuViewModel(new EmpresaMenuViewModel.Api(
            async () => { try { return await _api.GetAsync<EmpresasResponse>("/empresas"); } catch (ApiException) { return null; } },
            async id => { try { return await _api.PutAsync("/me/empresa", new SelecionarEmpresaRequest(id)); } catch (ApiException ex) { return ActionResult.Fail(ex.Message); } }),
            grupo);
        // Outra empresa: as listas abertas recarregam já filtradas por ela.
        menu.Trocou += AtualizarTelasAbertas;
        menu.PediuDadosEmpresa += id => AbrirCadastro(new CadastroEmpresaViewModel(false, new CadastroEmpresaViewModel.Api(
            () => Ler(() => _api.GetAsync<EmpresaDados>($"/empresas/{id}")),
            dados => Gravar(() => _api.PutAsync($"/empresas/{id}", dados)))));
        menu.PediuNovaEmpresa += codigo => AbrirCadastro(new CadastroEmpresaViewModel(false, new CadastroEmpresaViewModel.Api(
            () => Task.FromResult<object?>(null),
            dados => Gravar(() => _api.PostAsync("/empresas", dados))), codigo));
        menu.PediuDadosGrupo += () => AbrirCadastro(new CadastroEmpresaViewModel(true, new CadastroEmpresaViewModel.Api(
            () => Ler(() => _api.GetAsync<GrupoDados>("/grupo")),
            dados => Gravar(() => _api.PutAsync("/grupo", dados)))));
        return menu;
    }

    // Falha da API: a janela mostra a mensagem em vez de quebrar.
    private static async Task<object?> Ler<T>(Func<Task<T?>> ler) where T : class
    {
        try { return await ler(); } catch (ApiException) { return null; }
    }

    private static async Task<ActionResult> Gravar(Func<Task<ActionResult>> gravar)
    {
        try { return await gravar(); } catch (ApiException ex) { return ActionResult.Fail(ex.Message); }
    }

    private void AbrirCadastro(CadastroEmpresaViewModel cadastro)
    {
        FecharMenus();
        // Salvou: o nome do topo e as listas (nome/sigla da empresa) se atualizam.
        cadastro.Salvou += () => { _ = EmpresaMenu.CarregarAsync(); AtualizarTelasAbertas(); _ = AtualizarPermissoesAsync(ja: true); };
        PediuJanelaCadastro?.Invoke(cadastro);
    }

    private void AtualizarTelasAbertas()
    {
        foreach (var aba in Abas.Abas)
            if (aba.Conteudo is ITelaAtualizavel tela) tela.Atualizar();
    }

    [ObservableProperty]
    [NotifyPropertyChangedFor(nameof(Iniciais))]
    private string _nomeUsuario;

    [ObservableProperty]
    [NotifyPropertyChangedFor(nameof(TemFoto))]
    private string? _foto;

    public bool TemFoto => !string.IsNullOrWhiteSpace(Foto);
    public string Iniciais => Domain.Perfil.Perfil.Iniciais(NomeUsuario);

    // "Meu perfil" é uma janela própria do Windows: a View a abre. Ela também fornece a
    // escolha do arquivo da foto.
    public event Action<PerfilViewModel>? PediuJanelaPerfil;

    public Func<FotoEscolhida?> EscolherFoto { get; set; } = () => null;
    public string Versao { get; }
    public string Direitos => "© 2026 Tecnologia da Informação EngeBag";
    public IReadOnlyList<ModuloMenuViewModel> Modulos { get; }
    public PesquisaViewModel Pesquisa { get; }
    public GerenciadorAbas Abas { get; }
    public ObservableCollection<NotificationRow> Avisos { get; } = [];

    // Pedidos para a View (janelas do Windows e volta ao login).
    public event Action<Guid>? PediuRequisicao;
    public event Action? SaiuDaConta;

    // Aviso escuro no canto ("Limite de 12 abas...").
    [ObservableProperty]
    private string? _avisoTexto;

    // Diálogo de confirmação aberto (ou null).
    [ObservableProperty]
    private ConfirmacaoViewModel? _confirmacao;

    [ObservableProperty]
    [NotifyPropertyChangedFor(nameof(InicioAtivo), nameof(AgendaAtivo))]
    private string _moduloAtivo = Inicio;

    [ObservableProperty]
    [NotifyPropertyChangedFor(nameof(TemNaoLidos), nameof(NaoLidosTexto))]
    private int _naoLidos;

    [ObservableProperty]
    private bool _avisosAbertos;


    public bool InicioAtivo => ModuloAtivo == Inicio;
    public bool AgendaAtivo => ModuloAtivo == Agenda;
    public bool TemNaoLidos => NaoLidos > 0;
    public string NaoLidosTexto => NaoLidos > 9 ? "9+" : NaoLidos.ToString();
    public bool SemAvisos => Avisos.Count == 0;

    // Ao escolher uma tela (ou abrir a pesquisa/perfil), a faixa flutuante se recolhe.
    private void FecharMenus()
    {
        Faixa.Fechar();
        EmpresaMenu.Aberto = false;
    }

    // ---- Navegação ----

    // Início: nenhuma aba ativa (as abas continuam abertas na linha).
    [RelayCommand]
    public void AbrirInicio()
    {
        FecharMenus();
        Abas.MostrarInicio();
    }

    [RelayCommand]
    private void AbrirAgenda()
    {
        FecharMenus();
        Abas.Abrir(Agenda, () => new AbaViewModel(Agenda, "Agenda", Agenda, "Agenda", "Icone.Agenda",
            new TelaPendenteViewModel("Agenda", "Agenda", CatalogoTelas.AgendaDescricao)));
    }

    private void AbrirTela(TelaItemViewModel item)
    {
        FecharMenus();
        var id = $"{item.Modulo.Id}/{item.Nome}";
        Abas.Abrir(id, () => new AbaViewModel(id, item.Nome, item.Modulo.Id, item.Modulo.Nome, item.Modulo.Icone,
            item switch
            {
                { Lista: { } modo } => NovaLista(modo, item.Nome),
                { Propria: TelaPropria.Usuarios } => NovaTelaUsuarios(),
                { Propria: TelaPropria.Setores } => NovaTelaSetores(),
                _ => new TelaPendenteViewModel(item.Nome, item.Modulo.Nome, item.Descricao),
            }));
    }

    // ---- Cadastros › Usuários (só ADMIN; a API confere de novo) ----

    // A ficha do usuário é uma janela própria do Windows: a View a abre.
    public event Action<CadastroUsuarioViewModel>? PediuJanelaUsuario;

    private TelaUsuariosViewModel NovaTelaUsuarios()
    {
        var tela = new TelaUsuariosViewModel(new TelaUsuariosViewModel.Api(async q =>
        {
            try { return await _api.GetAsync<List<UsuarioLinha>>($"/usuarios?q={Uri.EscapeDataString(q)}"); }
            catch (ApiException) { return null; }
        }));
        tela.PediuCadastro += id => AbrirUsuario(id, tela);
        return tela;
    }

    private void AbrirUsuario(Guid? id, TelaUsuariosViewModel lista)
    {
        FecharMenus();
        var ficha = new CadastroUsuarioViewModel(id, new CadastroUsuarioViewModel.Api(
            async () => { try { return await _api.GetAsync<UsuarioFicha>(id is { } u ? $"/usuarios/{u}" : "/usuarios/opcoes"); } catch (ApiException) { return null; } },
            async dados =>
            {
                try { return await (id is { } u ? _api.PutAsync<UsuarioSalvo>($"/usuarios/{u}", dados) : _api.PostAsync<UsuarioSalvo>("/usuarios", dados)); }
                catch (ApiException ex) { return new UsuarioSalvo(false, Message: ex.Message); }
            },
            async () =>
            {
                try { return id is { } u ? await _api.PostAsync<UsuarioSalvo>($"/usuarios/{u}/senha", new { }) : new UsuarioSalvo(false); }
                catch (ApiException ex) { return new UsuarioSalvo(false, Message: ex.Message); }
            },
            async senha =>
            {
                try { return id is { } u ? await _api.PutAsync<UsuarioSalvo>($"/usuarios/{u}/senha", senha) : new UsuarioSalvo(false); }
                catch (ApiException ex) { return new UsuarioSalvo(false, Message: ex.Message); }
            }));
        ficha.Salvou += () => { _ = lista.CarregarAsync(); _ = AtualizarPermissoesAsync(ja: true); };
        PediuJanelaUsuario?.Invoke(ficha);
    }

    // ---- Cadastros › Setores (só ADMIN; a API confere de novo) ----

    // A ficha do setor é uma janela própria do Windows: a View a abre.
    public event Action<CadastroSetorViewModel>? PediuJanelaSetor;

    private TelaSetoresViewModel NovaTelaSetores()
    {
        var tela = new TelaSetoresViewModel(new TelaSetoresViewModel.Api(async q =>
        {
            try { return await _api.GetAsync<List<SetorLinha>>($"/setores?q={Uri.EscapeDataString(q)}"); }
            catch (ApiException) { return null; }
        }));
        tela.PediuCadastro += id => AbrirSetor(id, tela);
        return tela;
    }

    private void AbrirSetor(Guid? id, TelaSetoresViewModel lista)
    {
        FecharMenus();
        var ficha = new CadastroSetorViewModel(id, new CadastroSetorViewModel.Api(
            async () => { try { return await _api.GetAsync<SetorFicha>(id is { } s ? $"/setores/{s}" : "/setores/opcoes"); } catch (ApiException) { return null; } },
            async dados =>
            {
                try { return await (id is { } s ? _api.PutAsync<SetorSalvo>($"/setores/{s}", dados) : _api.PostAsync<SetorSalvo>("/setores", dados)); }
                catch (ApiException ex) { return new SetorSalvo(false, Message: ex.Message); }
            }));
        ficha.Salvou += () => { _ = lista.CarregarAsync(); _ = AtualizarPermissoesAsync(ja: true); };
        PediuJanelaSetor?.Invoke(ficha);
    }

    private TelaRequisicoesViewModel NovaLista(ListMode modo, string titulo)
    {
        var tela = new TelaRequisicoesViewModel(modo);
        tela.PediuFiltro += t => AbrirFiltro(t, titulo);
        return tela;
    }

    // ---- Janela de filtros ----

    // A janela de filtros é uma janela própria do Windows: a View a abre (e só traz para a
    // frente se a da mesma tela já estiver aberta).
    public event Action<FiltroViewModel>? PediuJanelaFiltro;

    private void AbrirFiltro(TelaRequisicoesViewModel tela, string titulo)
    {
        var api = new FiltroViewModel.Api(
            async t => (IReadOnlyList<FiltroSalvoDto>?)await _api.GetAsync<List<FiltroSalvoDto>>($"/filtros?tela={Uri.EscapeDataString(t)}") ?? [],
            req => _api.PostAsync("/filtros", req),
            (id, req) => _api.PutAsync($"/filtros/{id}", req),
            id => _api.DeleteAsync($"/filtros/{id}"));
        var janela = new FiltroViewModel(tela.Tela, titulo, tela.Filtro, tela.NomeFiltro, api);
        janela.Aplicou += tela.AplicarFiltro;
        PediuJanelaFiltro?.Invoke(janela);
    }

    // ---- Abas ----

    [RelayCommand]
    private void AtivarAba(AbaViewModel? aba) => Abas.Ativar(aba);

    [RelayCommand]
    private async Task FecharAbaAsync(AbaViewModel? aba)
    {
        if (aba is not null) await Abas.FecharAsync(aba);
    }

    [RelayCommand]
    private async Task FecharAbaAtivaAsync()
    {
        if (Abas.Ativa is { } aba) await Abas.FecharAsync(aba);
    }


    // Menu do botão direito numa aba: fechar as outras ou as da direita.
    [RelayCommand]
    private async Task FecharOutrasAbasAsync(AbaViewModel? aba)
    {
        if (aba is not null) await Abas.FecharOutrasAsync(aba);
    }

    [RelayCommand]
    private async Task FecharAbasDireitaAsync(AbaViewModel? aba)
    {
        if (aba is not null) await Abas.FecharDireitaAsync(aba);
    }

    // × no fim da linha de abas: fecha todas (uma confirmação só para as alteradas).
    [RelayCommand]
    private async Task FecharTodasAbasAsync() => await Abas.FecharTodasAsync();
    [RelayCommand]
    private void ProximaAba() => Abas.Proxima();

    // Barra de caminho: Voltar (aba anterior) e Atualizar (recarrega a tela, também no F5).
    [RelayCommand]
    private void Voltar() => Abas.Voltar();

    [RelayCommand]
    private void Atualizar()
    {
        if (Abas.Ativa?.Conteudo is ITelaAtualizavel tela) tela.Atualizar();
    }


    [RelayCommand]
    private void AbaAnterior() => Abas.Anterior();

    // Pergunta antes de fechar abas com alterações não salvas (seção 5.2).
    private async Task<bool> ConfirmarFechamentoAsync(IReadOnlyList<AbaViewModel> alteradas, bool varias)
    {
        var dialogo = !varias
            ? new ConfirmacaoViewModel($"Fechar a aba “{alteradas[0].Titulo}”?",
                "Esta aba tem alterações que ainda não foram salvas. Se fechar agora, elas serão perdidas.", "Fechar sem salvar")
            : new ConfirmacaoViewModel("Fechar as abas?",
                (alteradas.Count == 1
                    ? $"A aba “{alteradas[0].Titulo}” tem alterações não salvas."
                    : $"{alteradas.Count} abas têm alterações não salvas: {string.Join(", ", alteradas.Select(a => a.Titulo))}.")
                + " Se continuar, elas serão perdidas.", "Fechar mesmo assim");
        Confirmacao = dialogo;
        try { return await dialogo.Resposta; }
        finally { Confirmacao = null; }
    }

    private void MostrarAviso(string texto)
    {
        AvisoTexto = texto;
        _avisoTimer?.Cancel();
        var cancelar = _avisoTimer = new CancellationTokenSource();
        _ = Task.Delay(TimeSpan.FromSeconds(5), cancelar.Token).ContinueWith(t =>
        {
            if (!t.IsCanceled && AvisoTexto == texto) AvisoTexto = null;
        }, SynchronizationContext.Current is null ? TaskScheduler.Current : TaskScheduler.FromCurrentSynchronizationContext());
    }

    [RelayCommand]
    private void FecharAviso() => AvisoTexto = null;

    // Esc: cancela a confirmação aberta; senão, fecha a pesquisa.
    [RelayCommand]
    private void Esc()
    {
        if (Confirmacao is { } dialogo) dialogo.CancelarCommand.Execute(null);


        else Pesquisa.Fechar();
    }

    // Pesquisa global (Ctrl+K e clique na barra).
    [RelayCommand]
    private void AbrirPesquisa()
    {
        FecharMenus();
        AvisosAbertos = false;
        Pesquisa.Abrir();
    }

    // ---- Conta ----

    [RelayCommand]
    private void AbrirPerfil()
    {
        FecharMenus();
        AvisosAbertos = false;
        var perfil = new PerfilViewModel(_api.Me!,
            (nome, foto, remover) => _api.SaveProfileAsync(nome, foto, remover),
            (nova, atual) => _api.ChangePasswordAsync(nova, atual),
            () => EscolherFoto());
        perfil.Salvou += r => { NomeUsuario = r.DisplayName; Foto = r.AvatarUrl; };
        perfil.PediuSair += () => { perfil.FecharCommand.Execute(null); SairCommand.Execute(null); };
        PediuJanelaPerfil?.Invoke(perfil);
    }

    [RelayCommand]
    private async Task SairAsync()
    {
        await _api.LogoutAsync();
        SaiuDaConta?.Invoke();
    }

    // X da janela principal (pedido de 02/12/2026): pergunta se é para fechar o SUPPLY ou só
    // sair da conta. Devolve true quando a janela pode fechar; a saída da conta é feita aqui.
    public async Task<bool> PerguntarSaidaAsync()
    {
        if (Confirmacao is not null) return false;
        FecharMenus();
        AvisosAbertos = false;
        var dialogo = new ConfirmacaoViewModel("Sair do SUPPLY?",
            "Você pode fechar o sistema ou sair da sua conta para entrar com outro usuário.",
            "Fechar o SUPPLY", alternativa: "Sair da conta", perigo: false);
        Confirmacao = dialogo;
        EscolhaConfirmacao escolha;
        try { escolha = await dialogo.Escolha; }
        finally { Confirmacao = null; }
        if (escolha == EscolhaConfirmacao.Alternativa) await SairAsync();
        return escolha == EscolhaConfirmacao.Confirmar;
    }

    // ---- Avisos do sino ----

    public async Task AtualizarAvisosAsync()
    {
        try
        {
            var linhas = await _api.GetAsync<List<NotificationRow>>("/notificacoes") ?? [];
            Avisos.Clear();
            foreach (var linha in linhas) Avisos.Add(linha);
            NaoLidos = linhas.Count(l => !l.Read);
            OnPropertyChanged(nameof(SemAvisos));
        }
        catch (ApiException)
        {
            // O sino tenta de novo no próximo ciclo.
        }
    }

    // Atualiza o sino a cada minuto enquanto a janela estiver aberta.
    public async Task VigiarAvisosAsync(CancellationToken cancelar)
    {
        await AtualizarAvisosAsync();
        using var timer = new PeriodicTimer(TimeSpan.FromSeconds(60));
        try
        {
            while (await timer.WaitForNextTickAsync(cancelar)) await AtualizarAvisosAsync();
        }
        catch (OperationCanceledException) { }
    }

    [RelayCommand]
    private async Task AbrirAvisoAsync(NotificationRow? aviso)
    {
        if (aviso is null) return;
        AvisosAbertos = false;
        try { await _api.PostAsync($"/notificacoes/{aviso.Id}/lida"); } catch (ApiException) { }
        // Link no formato da versão web: /compras/fila?editar=<id>.
        var match = Regex.Match(aviso.Link ?? "", @"editar=([0-9a-fA-F-]{36})");
        if (match.Success && Guid.TryParse(match.Groups[1].Value, out var id)) PediuRequisicao?.Invoke(id);
        await AtualizarAvisosAsync();
    }

    // "0.1.1" da versão do assembly, sem o sufixo +hash do build.
    private static string VersaoDoApp()
    {
        var info = typeof(ShellViewModel).Assembly.GetCustomAttribute<AssemblyInformationalVersionAttribute>()?.InformationalVersion
                   ?? typeof(ShellViewModel).Assembly.GetName().Version?.ToString(3) ?? "";
        var mais = info.IndexOf('+');
        return mais >= 0 ? info[..mais] : info;
    }
}
