using CommunityToolkit.Mvvm.ComponentModel;
using InspectSupply.Desktop.Services;
using InspectSupply.Domain.Contracts;

namespace InspectSupply.Desktop.Views;

// Uma linha editável por item (valor da compra ou quantidade recebida), com o erro do campo.
public sealed partial class LineInput(RequisitionItemRow item, string initial) : ObservableObject
{
    public RequisitionItemRow Item { get; } = item;
    public string QuantityText => $"{Fmt.Quantity(Item.QuantityMilli)} {Item.Unit}";
    public string ReceivedText => $"{Fmt.Quantity(Item.ReceivedMilli)} {Item.Unit}";
    public string EstimatedText => Fmt.Money(Item.UnitPriceCents);
    public long RemainingMilli => Math.Max(0, Item.QuantityMilli - Item.ReceivedMilli);

    [ObservableProperty] private string _value = initial;
    [ObservableProperty] private string _error = "";
}
