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
    private readonly Dictionary<ListMode, TelaRequisicoesViewModel> _listas = [];

    public ShellViewModel(ApiClient api)
    {
        _api = api;
        var me = api.Me ?? throw new InvalidOperationException("Sem sessão.");
        BoasVindas = $"Bem-vindo de volta, {me.DisplayName}";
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

    public string BoasVindas { get; }
    public string Versao { get; }
    public string Direitos => "© 2026 Tecnologia da Informação EngeBag";
    public IReadOnlyList<ModuloMenuViewModel> Modulos { get; }
    public PesquisaViewModel Pesquisa { get; }
    public ObservableCollection<NotificationRow> Avisos { get; } = [];

    // Pedidos para a View (janelas do Windows e volta ao login).
    public event Action<Guid>? PediuRequisicao;
    public event Action? PediuTrocaDeSenha;
    public event Action? SaiuDaConta;

    [ObservableProperty]
    [NotifyPropertyChangedFor(nameof(TemConteudo))]
    private object? _conteudo;

    [ObservableProperty]
    [NotifyPropertyChangedFor(nameof(InicioAtivo), nameof(AgendaAtivo))]
    private string _moduloAtivo = Inicio;

    [ObservableProperty]
    [NotifyPropertyChangedFor(nameof(TemNaoLidos), nameof(NaoLidosTexto))]
    private int _naoLidos;

    [ObservableProperty]
    private bool _avisosAbertos;

    public bool TemConteudo => Conteudo is not null;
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

    [RelayCommand]
    public void AbrirInicio()
    {
        FecharMenus();
        Conteudo = null;
        ModuloAtivo = Inicio;
    }

    [RelayCommand]
    private void AbrirAgenda()
    {
        FecharMenus();
        Conteudo = new TelaPendenteViewModel("Agenda", "Agenda", CatalogoTelas.AgendaDescricao);
        ModuloAtivo = Agenda;
    }

    private void AbrirTela(TelaItemViewModel item)
    {
        FecharMenus();
        if (item.Lista is { } modo)
        {
            if (!_listas.TryGetValue(modo, out var lista)) _listas[modo] = lista = new TelaRequisicoesViewModel(modo);
            Conteudo = lista;
        }
        else
        {
            Conteudo = new TelaPendenteViewModel(item.Nome, item.Modulo.Nome, item.Descricao);
        }
        ModuloAtivo = item.Modulo.Id;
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
    private void TrocarSenha() => PediuTrocaDeSenha?.Invoke();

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
