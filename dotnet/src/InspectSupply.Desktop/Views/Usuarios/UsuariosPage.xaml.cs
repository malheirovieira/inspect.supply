using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Media;
using InspectSupply.Desktop.ViewModels;

namespace InspectSupply.Desktop.Views.Usuarios;

// Cadastros › Usuários. A lógica está no TelaUsuariosViewModel; aqui só o que é da grade:
// duplo clique numa linha (não no cabeçalho) e as teclas Enter e Insert.
public partial class UsuariosPage : UserControl
{
    public UsuariosPage()
    {
        InitializeComponent();
        Loaded += (_, _) => { if (DataContext is TelaUsuariosViewModel vm) _ = vm.AbriuAsync(); };
    }

    private TelaUsuariosViewModel? Vm => DataContext as TelaUsuariosViewModel;

    private void OnDuploClique(object sender, MouseButtonEventArgs e)
    {
        for (var o = e.OriginalSource as DependencyObject; o is not null && o != Tabela; o = VisualTreeHelper.GetParent(o))
            if (o is DataGridRow { Item: UsuarioLinhaView linha }) { Vm?.AbrirCommand.Execute(linha); return; }
    }

    private void OnTecla(object sender, KeyEventArgs e)
    {
        switch (e.Key)
        {
            case Key.Enter: e.Handled = true; Vm?.AbrirCommand.Execute(null); break;
            case Key.Insert: e.Handled = true; Vm?.IncluirCommand.Execute(null); break;
        }
    }
}
