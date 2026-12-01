using System.Windows;
using System.Windows.Controls.Primitives;
using System.Windows.Input;
using InspectSupply.Desktop.ViewModels;

namespace InspectSupply.Desktop.Views.Shell;

// Quem abre a ficha de uma requisição (a lista de Requisições chama por aqui).
public interface IAbreRequisicao
{
    void AbrirRequisicao(Guid id);
}

// Janela principal do SUPPLY. A lógica está no ShellViewModel; aqui fica só o que é da
// janela do Windows: minimizar, fechar, abrir o menu do perfil e as janelas modais antigas
// (ficha da requisição e troca de senha), que saem nas próximas fases.
public partial class MainWindow : Window, IAbreRequisicao
{
    private readonly ShellViewModel _vm;
    private readonly CancellationTokenSource _parar = new();

    public event Action? SaiuDaConta;

    public MainWindow(ShellViewModel vm)
    {
        InitializeComponent();
        DataContext = _vm = vm;
        vm.PediuRequisicao += AbrirRequisicao;
        vm.PediuTrocaDeSenha += AbrirTrocaDeSenha;
        vm.SaiuDaConta += () => SaiuDaConta?.Invoke();
        Loaded += (_, _) => _ = vm.VigiarAvisosAsync(_parar.Token);
        // Visual: a aba ativa sempre fica à vista na linha de abas.
        vm.Abas.PropertyChanged += (_, e) =>
        {
            if (e.PropertyName == nameof(GerenciadorAbas.Ativa) && vm.Abas.Ativa is { } aba)
                Dispatcher.BeginInvoke(() => (ChipsAbas.ItemContainerGenerator.ContainerFromItem(aba) as FrameworkElement)?.BringIntoView(),
                    System.Windows.Threading.DispatcherPriority.Loaded);
        };
        Closed += (_, _) => _parar.Cancel();
    }

    public void AbrirRequisicao(Guid id)
    {
        new RequisitionWindow(id) { Owner = this }.ShowDialog();
        _ = _vm.AtualizarAvisosAsync();
    }

    private void AbrirTrocaDeSenha()
    {
        if (new ChangePasswordWindow(mandatory: false) { Owner = this }.ShowDialog() == true)
            MessageBox.Show(this, "Senha alterada.", "SUPPLY", MessageBoxButton.OK, MessageBoxImage.Information);
    }

    private void OnPerfil(object sender, RoutedEventArgs e)
    {
        var menu = BotaoPerfil.ContextMenu!;
        menu.PlacementTarget = BotaoPerfil;
        menu.Placement = PlacementMode.Bottom;
        menu.IsOpen = true;
    }

    private void OnMinimizar(object sender, RoutedEventArgs e) => WindowState = WindowState.Minimized;

    // Ao abrir a pesquisa, o cursor vai direto para o campo.
    private void OnPesquisaVisivel(object sender, DependencyPropertyChangedEventArgs e)
    {
        if (e.NewValue is true)
            Dispatcher.BeginInvoke(() => { CampoPesquisa.Focus(); Keyboard.Focus(CampoPesquisa); }, System.Windows.Threading.DispatcherPriority.Input);
    }

    // Fecha a lista "N abas abertas" depois de escolher um item.
    private void OnItemListaAbas(object sender, RoutedEventArgs e) => ResumoAbas.IsChecked = false;

    // A roda do mouse rola a linha de abas na horizontal.
    private void OnRodaAbas(object sender, MouseWheelEventArgs e)
    {
        RolagemAbas.ScrollToHorizontalOffset(RolagemAbas.HorizontalOffset - e.Delta);
        e.Handled = true;
    }

    private void OnMaximizar(object sender, RoutedEventArgs e) =>
        WindowState = WindowState == WindowState.Maximized ? WindowState.Normal : WindowState.Maximized;

    private void OnFechar(object sender, RoutedEventArgs e) => Close();
}
