using System.Windows;
using InspectSupply.Desktop.Services;

namespace InspectSupply.Desktop.Views;

public partial class ChangePasswordWindow : Window
{
    public ChangePasswordWindow(bool mandatory)
    {
        InitializeComponent();
        if (mandatory) Intro.Text = "No primeiro acesso, troque a senha provisória por uma sua.";
        Loaded += (_, _) => NewPassword.Focus();
    }

    private async void OnSave(object sender, RoutedEventArgs e)
    {
        Error.Text = "";
        if (NewPassword.Password.Length < 8) { Error.Text = "Use pelo menos 8 caracteres."; return; }
        if (NewPassword.Password != Confirm.Password) { Error.Text = "As senhas não são iguais."; return; }
        Save.IsEnabled = false;
        try
        {
            var error = await ApiClient.Current.ChangePasswordAsync(NewPassword.Password);
            if (error is not null) { Error.Text = error; return; }
            DialogResult = true;
        }
        catch (ApiException ex)
        {
            Error.Text = ex.Message;
        }
        finally
        {
            Save.IsEnabled = true;
        }
    }
}
