using System.Windows;
using InspectSupply.Desktop.Services;
using InspectSupply.Domain.Common;
using InspectSupply.Domain.Contracts;
using InspectSupply.Domain.Requisicoes;

namespace InspectSupply.Desktop.Views;

// Ação com motivo (reprovar, devolver, cancelar, reabrir, desfazer recebimento)
// e, com `withDate`, a alteração da previsão (data + motivo).
public partial class ReasonDialog : Window
{
    private readonly Func<string, Task<ActionResult>>? _submit;

    public Func<string, string, Task<ActionResult>>? SubmitWithDate { get; set; }
    public ActionResult? Result { get; private set; }

    public ReasonDialog(string title, string prompt, Func<string, Task<ActionResult>>? submit, string? withDate = null, string? initialDate = null)
    {
        InitializeComponent();
        Title = title;
        Heading.Text = title;
        Prompt.Text = prompt;
        _submit = submit;
        if (withDate is not null)
        {
            DatePanel.Visibility = Visibility.Visible;
            DateLabel.Text = withDate;
            if (Dates.IsIsoDate(initialDate)) DateField.SelectedDate = Dates.ToDate(initialDate!).ToDateTime(TimeOnly.MinValue);
        }
        Loaded += (_, _) => Reason.Focus();
    }

    private async void OnConfirm(object sender, RoutedEventArgs e)
    {
        ReasonError.Text = DateError.Text = FormError.Text = "";
        if (Reason.Text.Trim().Length < Lifecycle.MinReason) { ReasonError.Text = Lifecycle.ReasonError; return; }
        string? date = null;
        if (DatePanel.Visibility == Visibility.Visible)
        {
            if (DateField.SelectedDate is not { } picked) { DateError.Text = "Escolha a data."; return; }
            date = Dates.ToIso(DateOnly.FromDateTime(picked));
        }

        Confirm.IsEnabled = false;
        try
        {
            var result = date is not null && SubmitWithDate is not null
                ? await SubmitWithDate(date, Reason.Text)
                : await _submit!(Reason.Text);
            if (result.Ok) { Result = result; DialogResult = true; return; }
            ReasonError.Text = result.Errors?.GetValueOrDefault("reason") ?? "";
            FormError.Text = ReasonError.Text.Length > 0 ? "" : result.Message ?? "Não foi possível concluir.";
        }
        catch (ApiException ex)
        {
            FormError.Text = ex.Message;
        }
        finally
        {
            Confirm.IsEnabled = true;
        }
    }
}
