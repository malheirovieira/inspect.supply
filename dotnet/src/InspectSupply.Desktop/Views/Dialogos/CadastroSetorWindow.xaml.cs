using System.Windows;
using InspectSupply.Desktop.ViewModels;

namespace InspectSupply.Desktop.Views.Dialogos;

// "Novo setor" / "Dados do setor" (Cadastros › Setores). Aqui só o que é da janela do
// Windows: carregar ao abrir, minimizar e fechar.
public partial class CadastroSetorWindow : Window
{
    public CadastroSetorWindow(CadastroSetorViewModel vm)
    {
        InitializeComponent();
        DataContext = vm;
        Title = $"{vm.Titulo} — SUPPLY";
        vm.Fechou += Close;
        Closed += (_, _) => vm.Fechou -= Close;
        Loaded += (_, _) => _ = vm.CarregarAsync();
    }

    private void OnMinimizar(object sender, RoutedEventArgs e) => WindowState = WindowState.Minimized;
}
