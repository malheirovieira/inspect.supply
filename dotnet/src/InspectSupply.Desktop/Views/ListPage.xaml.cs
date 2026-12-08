using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Media;
using InspectSupply.Desktop.Services;
using InspectSupply.Domain.Contracts;
using InspectSupply.Domain.Permissoes;
using InspectSupply.Domain.Requisicoes;

namespace InspectSupply.Desktop.Views;

// Pending, Rejected e Deliveries: Pedidos pendentes, Pedidos recusados e Acompanhamento de
// entregas (pedido de 08/12/2026), listas de consulta no escopo de cada pessoa.
public enum ListMode { Requisitions, Approvals, PurchaseQueue, ReceiptQueue, Pending, Rejected, Deliveries }

public sealed record StatusOption(string? Value, string Label);

// Linha da tabela já formatada.
public sealed class RequisitionRowView(RequisitionRow row)
{
    public RequisitionRow Row { get; } = row;
    public string NumberText => Row.Number ?? "Rascunho";
    public string StatusText => Fmt.StatusLabel(Row.Status, Row.Stage);
    // Pedidos recusados: etapa, quem recusou, quando e o motivo.
    public string DecisionStageText => Stage.Name(Row.Stage);
    public string DecisionByText => Row.DecisionBy ?? "—";
    public string DecisionAtText => Row.DecisionAt is null ? "—" : Fmt.When(Row.DecisionAt);
    public string DecisionReasonText => Row.DecisionReason ?? "—";
    // Entregas: compra e chegada.
    public string PurchaseText => Fmt.Day(Row.PurchaseDate);
    public string ArrivalText => Fmt.Day(Row.ArrivalDate);
    public Brush StatusFore => Fmt.Tone(Row.Status).Fore;
    public Brush StatusBack => Fmt.Tone(Row.Status).Back;
    public string TotalText => Fmt.Money(Row.EstimatedTotalCents);
    public string SubmittedText => Row.SubmittedAt is null ? "—" : Fmt.When(Row.SubmittedAt);
    public string ForecastText => Fmt.Day(Row.ForecastDate);
}

// Compras › Requisições, Aprovações, Fila de compras e Logística › Recebimento:
// a mesma tela com a lista e os filtros de cada fila (a API decide o que cada um vê).
public partial class ListPage : UserControl
{
    private ListMode _mode;
    private bool _loading;

    // Na janela principal, a lista vem de um DataTemplate: o modo chega pelo DataContext
    // (TelaRequisicoesViewModel) e a lista carrega ao aparecer.
    public ListPage()
    {
        InitializeComponent();
        DataContextChanged += (_, e) =>
        {
            if (e.OldValue is ViewModels.TelaRequisicoesViewModel antiga) antiga.PediuAtualizacao -= OnPediuAtualizacao;
            if (DataContext is not ViewModels.TelaRequisicoesViewModel tela) return;
            Configure(tela.Modo);
            tela.PediuAtualizacao += OnPediuAtualizacao;
        };
        Loaded += (_, _) => _ = ReloadAsync();
        // O + acompanha as permissões na hora (o administrador liberou "pedir" e "criar").
        Loaded += (_, _) =>
        {
            ApiClient.Current.MeMudou -= OnMeMudou;
            ApiClient.Current.MeMudou += OnMeMudou;
            Configure(_mode);
        };
        Unloaded += (_, _) => ApiClient.Current.MeMudou -= OnMeMudou;
    }

    private void OnMeMudou() => Configure(_mode);

    public ListPage(ListMode mode)
    {
        InitializeComponent();
        Configure(mode);
    }

    private void Configure(ListMode mode)
    {
        _mode = mode;
        SearchBox.Visibility = mode == ListMode.Approvals ? Visibility.Collapsed : Visibility.Visible;
        // Colunas próprias de cada lista.
        var recusados = mode == ListMode.Rejected;
        var entregas = mode == ListMode.Deliveries;
        foreach (var coluna in new DataGridColumn[] { ColEtapaRecusa, ColRecusadoPor, ColRecusadoEm, ColMotivo })
            coluna.Visibility = recusados ? Visibility.Visible : Visibility.Collapsed;
        foreach (var coluna in new DataGridColumn[] { ColCompradaEm, ColChegada })
            coluna.Visibility = entregas ? Visibility.Visible : Visibility.Collapsed;
        foreach (var coluna in new DataGridColumn[] { ColItens, ColTotal })
            coluna.Visibility = recusados || entregas ? Visibility.Collapsed : Visibility.Visible;
        ColPrevisao.Visibility = recusados ? Visibility.Collapsed : Visibility.Visible;
        // Incluir: sempre à vista na tela de Requisições; sem permissão de pedir, fica apagado
        // e a dica explica (antes o botão sumia e a pessoa não sabia por quê).
        var me = ApiClient.Current.Me;
        var podePedir = me?.CanRequest == true && me.Pode(Permissoes.Requisicoes, Acao.Incluir);
        NewGroup.Visibility = mode == ListMode.Requisitions ? Visibility.Visible : Visibility.Collapsed;
        NewButton.IsEnabled = podePedir;
        NewButton.ToolTip = podePedir
            ? "Incluir requisição (Insert)"
            : me?.Pode(Permissoes.Requisicoes, Acao.Incluir) == false
                ? "Você não tem a permissão de incluir requisições. Fale com o administrador."
                : "Você ainda não pode criar requisições: falta a permissão de pedir numa empresa e de criar num setor. Fale com o administrador.";
    }

    private ViewModels.TelaRequisicoesViewModel? Tela => DataContext as ViewModels.TelaRequisicoesViewModel;
    private string Path()
    {
        var basePath = _mode switch
        {
            ListMode.Approvals => "/aprovacoes",
            ListMode.PurchaseQueue => "/compras/fila",
            ListMode.ReceiptQueue => "/logistica/recebimento",
            ListMode.Pending => "/requisicoes/pendentes",
            ListMode.Rejected => "/requisicoes/recusadas",
            ListMode.Deliveries => "/entregas",
            _ => "/requisicoes",
        };
        var query = new List<string>();
        if (Search.Text.Trim() is { Length: > 0 } q) query.Add($"q={Uri.EscapeDataString(q)}");
        // Condições da janela de filtros, em JSON (a API valida de novo).
        if (Tela is { TemFiltro: true } tela)
            query.Add($"filtro={Uri.EscapeDataString(System.Text.Json.JsonSerializer.Serialize(tela.Filtro, System.Text.Json.JsonSerializerOptions.Web))}");
        return query.Count == 0 ? basePath : $"{basePath}?{string.Join('&', query)}";
    }

    public async Task ReloadAsync()
    {
        if (_loading) return;
        _loading = true;
        Info.Text = "Carregando...";
        try
        {
            var rows = await ApiClient.Current.GetAsync<List<RequisitionRow>>(Path()) ?? [];
            Table.ItemsSource = rows.Select(r => new RequisitionRowView(r)).ToList();
            Empty.Visibility = rows.Count == 0 ? Visibility.Visible : Visibility.Collapsed;
            var filtered = Search.Text.Trim().Length > 0 || Tela?.TemFiltro == true;
            (EmptyTitle.Text, EmptyText.Text) = (_mode, filtered) switch
            {
                (_, true) => ("Nada encontrado", "Nenhuma requisição com esses filtros."),
                (ListMode.Approvals, _) => ("Nada para aprovar", "Quando uma requisição do seu setor precisar da sua aprovação, ela aparece aqui."),
                (ListMode.PurchaseQueue, _) => ("Fila vazia", "As requisições aprovadas das empresas em que você compra aparecem aqui."),
                (ListMode.ReceiptQueue, _) => ("Nada para receber", "As requisições compradas das empresas em que você recebe aparecem aqui."),
                (ListMode.Pending, _) => ("Nenhum pedido pendente", "Os pedidos que aguardam a aprovação do gestor ou da diretoria aparecem aqui."),
                (ListMode.Rejected, _) => ("Nenhum pedido recusado", "Os pedidos recusados pelo gestor ou pela diretoria aparecem aqui, com o motivo."),
                (ListMode.Deliveries, _) => ("Nenhuma entrega em andamento", "Os pedidos comprados aparecem aqui, com a previsão de chegada e o recebimento."),
                _ => ("Nenhuma requisição", "Clique em “Nova requisição” para pedir o que sua área precisa."),
            };
            Info.Text = rows.Count == 0 ? "" : rows.Count >= 200 ? "Mostrando as 200 mais recentes. Use a busca para encontrar as antigas." : $"{rows.Count} requisição(ões).";
        }
        catch (ApiException ex)
        {
            Info.Text = ex.Message;
        }
        finally
        {
            _loading = false;
        }
    }

    private void OnRefresh(object sender, RoutedEventArgs e) => _ = ReloadAsync();
    private void OnPediuAtualizacao() => _ = ReloadAsync();

    // Limpar: busca vazia e sem filtro (AplicarFiltro recarrega; sem filtro, recarrega aqui).
    private void OnClear(object sender, RoutedEventArgs e)
    {
        Search.Text = "";
        if (Tela is { TemFiltro: true } tela) tela.AplicarFiltro([], null);
        else _ = ReloadAsync();
    }

    private void OnSearchKey(object sender, KeyEventArgs e) { if (e.Key == Key.Enter) _ = ReloadAsync(); }

    // Teclas da grade (painel Ajuda): Enter edita, Insert inclui, Delete exclui.
    private void OnGridKey(object sender, KeyEventArgs e)
    {
        switch (e.Key)
        {
            case Key.Enter: e.Handled = true; OpenSelected(); break;
            case Key.Insert when NewGroup.Visibility == Visibility.Visible && NewButton.IsEnabled: e.Handled = true; OnNew(sender, e); break;
            case Key.Delete: e.Handled = true; _ = DeleteSelectedAsync(); break;
        }
    }

    // Só o rascunho pode ser excluído: o da própria pessoa ou, para o administrador, qualquer um
    // (decisão de 03/12/2026; a API confere de novo).
    private async Task DeleteSelectedAsync()
    {
        if (Table.SelectedItem is not RequisitionRowView view) return;
        var owner = Window.GetWindow(this);
        var admin = ApiClient.Current.Me?.Role == Roles.Admin;
        if (ApiClient.Current.Me?.Pode(Permissoes.Requisicoes, Acao.Excluir) == false)
        {
            MessageBox.Show(owner, "Você não tem a permissão de excluir requisições.", "Excluir", MessageBoxButton.OK, MessageBoxImage.Information);
            return;
        }
        if (view.Row.Status != "RASCUNHO" || (!view.Row.Mine && !admin))
        {
            MessageBox.Show(owner, "Só os seus rascunhos podem ser excluídos.", "Excluir", MessageBoxButton.OK, MessageBoxImage.Information);
            return;
        }
        if (MessageBox.Show(owner, "Excluir este rascunho? Os itens e as fotos também serão apagados.", "Excluir rascunho",
                MessageBoxButton.OKCancel, MessageBoxImage.Warning) != MessageBoxResult.OK) return;
        var result = await ApiClient.Current.DeleteAsync($"/requisicoes/{view.Row.Id}");
        if (!result.Ok) MessageBox.Show(owner, result.Message ?? "Não foi possível excluir.", "Excluir", MessageBoxButton.OK, MessageBoxImage.Warning);
        await ReloadAsync();
    }

    private void OnOpen(object sender, MouseButtonEventArgs e) => OpenSelected();

    private void OpenSelected()
    {
        if (Table.SelectedItem is RequisitionRowView row) OpenRequisition(row.Row.Id);
    }

    private async void OnNew(object sender, RoutedEventArgs e)
    {
        var dialog = new NewRequisitionDialog { Owner = Window.GetWindow(this) };
        if (!await dialog.LoadAsync()) return;
        if (dialog.ShowDialog() == true && dialog.CreatedId is { } id) OpenRequisition(id);
    }

    // Abre a ficha (janela modal) e atualiza a lista ao fechar.
    private void OpenRequisition(Guid id)
    {
        if (Window.GetWindow(this) is not Shell.IAbreRequisicao host) return;
        host.AbrirRequisicao(id);
        _ = ReloadAsync();
    }
}
