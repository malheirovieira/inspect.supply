using System.Windows;
using System.Windows.Controls;
using InspectSupply.Desktop.Services;
using InspectSupply.Domain.Contracts;

namespace InspectSupply.Desktop.Views;

// "Nova requisição": empresa em que a pessoa pode pedir × setor em que pode criar.
public partial class NewRequisitionDialog : Window
{
    private sealed record UnitChoice(RequestOptionDto Option)
    {
        public string Label => $"{Option.UnitName} ({Option.UnitPrefix})";
    }

    public Guid? CreatedId { get; private set; }

    public NewRequisitionDialog() => InitializeComponent();

    public async Task<bool> LoadAsync()
    {
        try
        {
            var options = await ApiClient.Current.GetAsync<List<RequestOptionDto>>("/requisicoes/opcoes") ?? [];
            if (options.Count == 0)
            {
                MessageBox.Show(Owner, "Você ainda não pode abrir requisições: falta a permissão de pedir numa empresa e de criar num setor. Fale com o administrador.",
                    "Nova requisição", MessageBoxButton.OK, MessageBoxImage.Information);
                return false;
            }
            var choices = options.Select(o => new UnitChoice(o)).ToList();
            Unit.ItemsSource = choices;
            // Já vem com a empresa selecionada no topo (botão da empresa), se a pessoa pede nela.
            var selecionada = (await ApiClient.Current.GetAsync<EmpresasResponse>("/empresas"))?.SelecionadaId;
            Unit.SelectedIndex = Math.Max(0, choices.FindIndex(c => c.Option.UnitId == selecionada));
            return true;
        }
        catch (ApiException ex)
        {
            MessageBox.Show(Owner, ex.Message, "Nova requisição", MessageBoxButton.OK, MessageBoxImage.Warning);
            return false;
        }
    }

    private void OnUnitChanged(object sender, SelectionChangedEventArgs e)
    {
        var departments = (Unit.SelectedItem as UnitChoice)?.Option.Departments ?? [];
        Department.ItemsSource = departments;
        Department.SelectedIndex = departments.Count == 1 ? 0 : -1;
    }

    private async void OnCreate(object sender, RoutedEventArgs e)
    {
        Error.Text = "";
        if (Unit.SelectedItem is not UnitChoice unit) { Error.Text = "Escolha a empresa."; return; }
        if (Department.SelectedItem is not DepartmentChoice department) { Error.Text = "Escolha o setor."; return; }
        Create.IsEnabled = false;
        try
        {
            var result = await ApiClient.Current.PostAsync("/requisicoes", new CreateDraftRequest(unit.Option.UnitId, department.Id));
            if (!result.Ok) { Error.Text = result.Message ?? "Não foi possível criar."; return; }
            if (!string.IsNullOrEmpty(result.Message)) MessageBox.Show(this, result.Message, "Nova requisição", MessageBoxButton.OK, MessageBoxImage.Information);
            CreatedId = result.Id;
            DialogResult = true;
        }
        catch (ApiException ex)
        {
            Error.Text = ex.Message;
        }
        finally
        {
            Create.IsEnabled = true;
        }
    }
}
