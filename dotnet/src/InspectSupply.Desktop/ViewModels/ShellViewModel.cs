using System.Collections.ObjectModel;
using System.Reflection;
using System.Text.RegularExpressions;
using CommunityToolkit.Mvvm.ComponentModel;
using CommunityToolkit.Mvvm.Input;
using InspectSupply.Desktop.Navegacao;
using InspectSupply.Desktop.Services;
using InspectSupply.Desktop.Views;
using InspectSupply.Domain.Contracts;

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
        _boasVindas = $"Bem-vindo de volta, {me.DisplayName}";
        Versao = $"Versão {VersaoDoApp()}";

        // O menu mostra o que a pessoa pode abrir; a API confere tudo de novo em cada ação.
        bool Permitida(ListMode modo) => modo switch
        {
            ListMode.Approvals => me.IsApprover,
            ListMode.PurchaseQueue => me.IsBuyer,
            ListMode.ReceiptQueue => me.IsReceiver,
            _ => true,
        };
        Modulos = CatalogoTelas.Modulos.Select(m => new ModuloMenuViewModel(m, Permitida, AbrirTela)).ToList();
        foreach (var modulo in Modulos) modulo.Abriu += FecharOutrosMenus;
        Pesquisa = CriarPesquisa();

        Abas = new GerenciadorAbas(ConfirmarFechamentoAsync);
        Abas.Aviso += MostrarAviso;
        Abas.PropertyChanged += (_, e) =>
        {
            if (e.PropertyName != nameof(GerenciadorAbas.Ativa)) return;
            ModuloAtivo = Abas.Ativa?.ModuloId ?? Inicio;
            AvisoTexto = null;
        };
    }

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
        var sugestoes = new[] { agenda, porNome["Solicitação de compra"], porNome["Pedido de compra"], porNome["Aprovação de compras"] };

        async Task<IReadOnlyList<ResultadoPesquisa>> BuscarRequisicoes(string termo, CancellationToken cancelar)
        {
            var linhas = await _api.GetAsync<List<RequisitionRow>>($"/requisicoes?q={Uri.EscapeDataString(termo)}") ?? [];
            cancelar.ThrowIfCancellationRequested();
            return linhas.Select(l => PesquisaViewModel.Requisicao(l, () => PediuRequisicao?.Invoke(l.Id))).ToList();
        }

        return new PesquisaViewModel(telas, sugestoes, BuscarRequisicoes);
    }

    [ObservableProperty]
    private string _boasVindas;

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

    partial void OnModuloAtivoChanged(string value)
    {
        foreach (var modulo in Modulos) modulo.Ativo = modulo.Id == value;
    }

    private void FecharOutrosMenus(ModuloMenuViewModel aberto)
    {
        foreach (var modulo in Modulos)
            if (!ReferenceEquals(modulo, aberto)) modulo.MenuAberto = false;
    }

    private void FecharMenus()
    {
        foreach (var modulo in Modulos) modulo.MenuAberto = false;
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
            item.Lista is { } modo ? NovaLista(modo, item.Nome) : new TelaPendenteViewModel(item.Nome, item.Modulo.Nome, item.Descricao)));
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
        perfil.Salvou += r => BoasVindas = $"Bem-vindo de volta, {r.DisplayName}";
        perfil.PediuSair += () => { perfil.FecharCommand.Execute(null); SairCommand.Execute(null); };
        PediuJanelaPerfil?.Invoke(perfil);
    }

    [RelayCommand]
    private async Task SairAsync()
    {
        await _api.LogoutAsync();
        SaiuDaConta?.Invoke();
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
