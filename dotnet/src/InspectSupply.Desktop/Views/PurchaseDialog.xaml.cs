using System.Windows;
using InspectSupply.Desktop.Services;
using InspectSupply.Domain.Common;
using InspectSupply.Domain.Contracts;
using InspectSupply.Domain.Requisicoes;

namespace InspectSupply.Desktop.Views;

// Compra: data da compra (hoje ou antes), previsão (hoje ou depois) e o valor
// unitário de TODO item. Acima do aprovado, a API manda de volta para aprovação.
public partial class PurchaseDialog : Window
{
    private readonly RequisitionDetail _detail;
    private readonly List<LineInput> _lines;

    public ActionResult? Result { get; private set; }

    public PurchaseDialog(RequisitionDetail detail)
    {
        InitializeComponent();
        _detail = detail;
        Intro.Text = $"{detail.Number} · aprovado: {Fmt.Money(detail.ApprovedTotalCents ?? detail.EstimatedTotalCents)}. Se passar do aprovado, pode precisar de nova aprovação do gestor ou da Diretoria, conforme os valores da empresa.";
        PurchaseDate.SelectedDate = DateTime.Today;
        // Valor sugerido: o da compra anterior (reaberta) ou o estimado.
        _lines = detail.Items.Select(i => new LineInput(i, Money.Format(i.PurchaseUnitPriceCents ?? i.UnitPriceCents))).ToList();
        Lines.ItemsSource = _lines;
        UpdateTotal();
    }

    private void OnPriceChanged(object sender, System.Windows.Controls.TextChangedEventArgs e) => UpdateTotal();

    private void UpdateTotal()
    {
        if (_lines is null) return;
        var parsed = _lines.Select(l => (l.Item.QuantityMilli, Price: Money.Parse(l.Value))).ToList();
        TotalText.Text = parsed.All(p => p.Price is > 0)
            ? $"Total da compra: {Fmt.Money(Items.RequisitionTotal(parsed.Select(p => (p.QuantityMilli, p.Price!.Value))))}"
            : "Total da compra: —";
    }

    private static string? Iso(DateTime? value) => value is { } v ? Dates.ToIso(DateOnly.FromDateTime(v)) : null;

    private async void OnConfirm(object sender, RoutedEventArgs e)
    {
        PurchaseDateError.Text = ForecastDateError.Text = FormError.Text = "";
        foreach (var line in _lines) line.Error = "";

        var request = new PurchaseRequest(Iso(PurchaseDate.SelectedDate) ?? "", Iso(ForecastDate.SelectedDate) ?? "", _lines.ToDictionary(l => l.Item.Id, l => l.Value));
        // Mesma validação do servidor, para responder na hora.
        var (_, errors) = Purchase.Validate(new PurchaseInput(request.PurchaseDate, request.ForecastDate, request.Prices), _lines.Select(l => (l.Item.Id, l.Item.QuantityMilli)).ToList(), Dates.TodayIso());
        if (errors.Count > 0) { Show(errors); return; }

        Confirm.IsEnabled = false;
        try
        {
            var result = await ApiClient.Current.PostAsync($"/requisicoes/{_detail.Id}/comprar", request);
            if (result.Ok) { Result = result; DialogResult = true; return; }
            if (result.Errors is { Count: > 0 } server) Show(server);
            FormError.Text = result.Message ?? "Não foi possível registrar a compra.";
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
        PurchaseDateError.Text = errors.GetValueOrDefault("purchaseDate") ?? "";
        ForecastDateError.Text = errors.GetValueOrDefault("forecastDate") ?? "";
        foreach (var line in _lines) line.Error = errors.GetValueOrDefault($"price:{line.Item.Id}") ?? "";
    }
}
