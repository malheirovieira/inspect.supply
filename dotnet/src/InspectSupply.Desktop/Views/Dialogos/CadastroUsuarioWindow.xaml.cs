using System.Windows;
using InspectSupply.Desktop.ViewModels;

namespace InspectSupply.Desktop.Views.Dialogos;

// "Novo usuário" / "Dados do usuário" (Cadastros › Usuários). Aqui só o que é da janela do
// Windows: carregar ao abrir, copiar a senha para a área de transferência, minimizar e fechar.
public partial class CadastroUsuarioWindow : Window
{
    public CadastroUsuarioWindow(CadastroUsuarioViewModel vm)
    {
        InitializeComponent();
        DataContext = vm;
        Title = $"{vm.Titulo} — SUPPLY";
        vm.Copiar = texto => { try { Clipboard.SetText(texto); } catch (System.Runtime.InteropServices.ExternalException) { } };
        vm.Fechou += Close;
        Closed += (_, _) => vm.Fechou -= Close;
        Loaded += (_, _) => _ = vm.CarregarAsync();
    }

    private void OnMinimizar(object sender, RoutedEventArgs e) => WindowState = WindowState.Minimized;
}
