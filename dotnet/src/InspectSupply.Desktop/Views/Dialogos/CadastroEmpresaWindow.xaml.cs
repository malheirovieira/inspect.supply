using System.Windows;
using InspectSupply.Desktop.ViewModels;

namespace InspectSupply.Desktop.Views.Dialogos;

// "Dados da empresa" / "Grupo empresarial" fora da janela principal. Aqui só o que é da
// janela do Windows: carregar ao abrir, minimizar e fechar quando o ViewModel termina.
public partial class CadastroEmpresaWindow : Window
{
    public CadastroEmpresaWindow(CadastroEmpresaViewModel vm)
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
