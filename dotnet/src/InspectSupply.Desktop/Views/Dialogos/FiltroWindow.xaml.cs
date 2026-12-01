using System.Windows;
using InspectSupply.Desktop.ViewModels;

namespace InspectSupply.Desktop.Views.Dialogos;

// Janela de filtros fora da janela principal. Só o que é da janela do Windows fica aqui:
// minimizar e fechar quando o ViewModel termina (Aplicar, Limpar, Fechar ou Esc).
public partial class FiltroWindow : Window
{
    public FiltroWindow(FiltroViewModel vm)
    {
        InitializeComponent();
        DataContext = vm;
        Title = $"Filtros · {vm.TituloTela} — SUPPLY";
        vm.Fechou += Close;
        Closed += (_, _) => vm.Fechou -= Close;
        Loaded += async (_, _) => await vm.CarregarAsync();
    }

    public FiltroViewModel ViewModel => (FiltroViewModel)DataContext;

    private void OnMinimizar(object sender, RoutedEventArgs e) => WindowState = WindowState.Minimized;
}
