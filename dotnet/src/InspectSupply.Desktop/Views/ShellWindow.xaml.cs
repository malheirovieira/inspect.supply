using System.Text.RegularExpressions;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Threading;
using InspectSupply.Desktop.Services;
using InspectSupply.Domain.Contracts;
using InspectSupply.Domain.Requisicoes;

namespace InspectSupply.Desktop.Views;

public partial class ShellWindow : Window
{
    private readonly DispatcherTimer _bellTimer = new() { Interval = TimeSpan.FromSeconds(60) };
    private readonly Dictionary<string, ListPage> _pages = [];

    public event Action? SignedOut;

    public ShellWindow()
    {
        InitializeComponent();
        var me = ApiClient.Current.Me!;
        CompanyName.Text = me.CompanyName;
        UserName.Text = me.DisplayName;
        UserRole.Text = Roles.Labels.TryGetValue(me.Role, out var role) ? role : me.Role;
        Initials.Text = string.Concat(me.DisplayName.Split(' ', StringSplitOptions.RemoveEmptyEntries).Take(2).Select(p => char.ToUpperInvariant(p[0])));

        // O menu mostra o que a pessoa usa; o servidor confere tudo de novo em cada ação.
        NavAprovacoes.Visibility = me.IsApprover ? Visibility.Visible : Visibility.Collapsed;
        NavFila.Visibility = me.IsBuyer ? Visibility.Visible : Visibility.Collapsed;
        NavRecebimento.Visibility = me.IsReceiver ? Visibility.Visible : Visibility.Collapsed;
        NavLogisticaTitle.Visibility = NavRecebimento.Visibility;

        _bellTimer.Tick += async (_, _) => await RefreshBellAsync();
        Loaded += async (_, _) =>
        {
            NavRequisicoes.IsChecked = true;
            await RefreshBellAsync();
            _bellTimer.Start();
        };
        Closed += (_, _) => _bellTimer.Stop();
    }

    private void OnNav(object sender, RoutedEventArgs e)
    {
        var key = (string)((RadioButton)sender).Tag;
        if (!_pages.TryGetValue(key, out var page))
        {
            page = new ListPage(key switch
            {
                "aprovacoes" => ListMode.Approvals,
                "fila" => ListMode.PurchaseQueue,
                "recebimento" => ListMode.ReceiptQueue,
                _ => ListMode.Requisitions,
            });
            _pages[key] = page;
        }
        Page.Content = page;
        _ = page.ReloadAsync();
    }

    // Abre a ficha a partir de um aviso e atualiza a lista visível ao fechar.
    public void OpenRequisition(Guid id)
    {
        var window = new RequisitionWindow(id) { Owner = this };
        window.ShowDialog();
        if (Page.Content is ListPage page) _ = page.ReloadAsync();
        _ = RefreshBellAsync();
    }

    // ---- Avisos ----

    private async Task RefreshBellAsync()
    {
        try
        {
            var rows = await ApiClient.Current.GetAsync<List<NotificationRow>>("/notificacoes") ?? [];
            BellList.ItemsSource = rows;
            BellEmpty.Visibility = rows.Count == 0 ? Visibility.Visible : Visibility.Collapsed;
            var unread = rows.Count(r => !r.Read);
            BellBadge.Visibility = unread > 0 ? Visibility.Visible : Visibility.Collapsed;
            BellCount.Text = unread > 9 ? "9+" : unread.ToString();
        }
        catch (ApiException)
        {
            // O sino tenta de novo no próximo minuto.
        }
    }

    private void OnBell(object sender, RoutedEventArgs e) => BellPopup.IsOpen = !BellPopup.IsOpen;

    private async void OnNotification(object sender, RoutedEventArgs e)
    {
        if (((Button)sender).Tag is not NotificationRow row) return;
        BellPopup.IsOpen = false;
        try { await ApiClient.Current.PostAsync($"/notificacoes/{row.Id}/lida"); } catch (ApiException) { }
        // Link no formato da versão web: /compras/fila?editar=<id>.
        var match = Regex.Match(row.Link ?? "", @"editar=([0-9a-fA-F-]{36})");
        if (match.Success && Guid.TryParse(match.Groups[1].Value, out var id)) OpenRequisition(id);
        else await RefreshBellAsync();
    }

    // ---- Conta ----

    private void OnUserMenu(object sender, RoutedEventArgs e)
    {
        UserButton.ContextMenu!.PlacementTarget = UserButton;
        UserButton.ContextMenu.Placement = System.Windows.Controls.Primitives.PlacementMode.Bottom;
        UserButton.ContextMenu.IsOpen = true;
    }

    private void OnChangePassword(object sender, RoutedEventArgs e)
    {
        if (new ChangePasswordWindow(mandatory: false) { Owner = this }.ShowDialog() == true)
            MessageBox.Show(this, "Senha alterada.", "Inspect Supply", MessageBoxButton.OK, MessageBoxImage.Information);
    }

    private async void OnSignOut(object sender, RoutedEventArgs e)
    {
        await ApiClient.Current.LogoutAsync();
        SignedOut?.Invoke();
    }
}
