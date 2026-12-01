using System.Windows;
using InspectSupply.Desktop.ViewModels;

namespace InspectSupply.Desktop.Views.Dialogos;

// "Meu perfil" fora da janela principal. Só o que é da janela do Windows fica aqui:
// minimizar e fechar quando o ViewModel termina (Salvar, Cancelar, Fechar, Esc ou Sair).
public partial class PerfilWindow : Window
{
    public PerfilWindow(PerfilViewModel vm)
    {
        InitializeComponent();
        DataContext = vm;
        Title = "Meu perfil — SUPPLY";
        vm.Fechou += Close;
        Closed += (_, _) => vm.Fechou -= Close;
    }

    public PerfilViewModel ViewModel => (PerfilViewModel)DataContext;

    private void OnMinimizar(object sender, RoutedEventArgs e) => WindowState = WindowState.Minimized;
}
