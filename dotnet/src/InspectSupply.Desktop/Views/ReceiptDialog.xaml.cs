using System.Windows;
using InspectSupply.Desktop.Services;
using InspectSupply.Domain.Common;
using InspectSupply.Domain.Contracts;
using InspectSupply.Domain.Requisicoes;

namespace InspectSupply.Desktop.Views;

// Recebimento por item: uma data de chegada (entre a compra e hoje) e a
// quantidade de cada item que chegou. Passar do pedido é aceito, com aviso no histórico.
public partial class ReceiptDialog : Window
{
    private readonly RequisitionDetail _detail;
    private readonly List<LineInput> _lines;

    public ActionResult? Result { get; private set; }

    public ReceiptDialog(RequisitionDetail detail)
    {
        InitializeComponent();
        _detail = detail;
        ReceivedOn.SelectedDate = DateTime.Today;
        _lines = detail.Items.Select(i => new LineInput(i, "")).ToList();
        Lines.ItemsSource = _lines;
    }

    private void OnReceiveAll(object sender, RoutedEventArgs e)
    {
        foreach (var line in _lines) line.Value = line.RemainingMilli > 0 ? Items.FormatQuantity(line.RemainingMilli).Replace(".", "") : "";
    }

    private async void OnConfirm(object sender, RoutedEventArgs e)
    {
        ReceivedOnError.Text = FormError.Text = "";
        foreach (var line in _lines) line.Error = "";
        var date = ReceivedOn.SelectedDate is { } d ? Dates.ToIso(DateOnly.FromDateTime(d)) : "";
        var request = new ReceiptRequest(date, _lines.ToDictionary(l => l.Item.Id, l => l.Value));

        // Mesma validação do servidor, para responder na hora.
        var check = Receipt.Validate(new ReceiptInput(date, request.Quantities), _lines.Select(l => (l.Item.Id, l.Item.Unit)).ToList(), Dates.TodayIso(), _detail.PurchaseDate);
        if (check.ReceivedOn is null) { Show(check.Errors); return; }

        Confirm.IsEnabled = false;
        try
        {
            var result = await ApiClient.Current.PostAsync($"/requisicoes/{_detail.Id}/receber", request);
            if (result.Ok) { Result = result; DialogResult = true; return; }
            if (result.Errors is { Count: > 0 } server) Show(server);
            FormError.Text = result.Message ?? "Não foi possível registrar o recebimento.";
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

    private void Show(IReadOnlyDictionary<string, string> errors)
    {
        ReceivedOnError.Text = errors.GetValueOrDefault("receivedOn") ?? "";
        FormError.Text = errors.GetValueOrDefault("form") ?? "";
        foreach (var line in _lines) line.Error = errors.GetValueOrDefault($"qty:{line.Item.Id}") ?? "";
    }
}
