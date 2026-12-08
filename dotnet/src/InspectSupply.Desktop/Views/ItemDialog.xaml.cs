using System.IO;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Threading;
using InspectSupply.Desktop.Services;
using InspectSupply.Domain.Common;
using InspectSupply.Domain.Contracts;
using InspectSupply.Domain.Requisicoes;
using Microsoft.Win32;

namespace InspectSupply.Desktop.Views;

// Item da requisição: produto do catálogo liberado para a empresa, quantidade
// (UN só inteiro), valor estimado, necessidade (hoje ou depois), uso e foto.
// As mesmas regras de Items.Validate rodam aqui e no servidor.
public partial class ItemDialog : Window
{
    private readonly Guid _requisitionId;
    private readonly RequisitionItemRow? _item;
    private readonly DispatcherTimer _debounce = new() { Interval = TimeSpan.FromMilliseconds(300) };
    private ProductOption? _product;
    private (byte[] Bytes, string FileName, string ContentType)? _photo;
    private bool _removePhoto;
    private int _searchVersion;

    public ItemDialog(Guid requisitionId, RequisitionItemRow? item)
    {
        InitializeComponent();
        _requisitionId = requisitionId;
        _item = item;
        _debounce.Tick += async (_, _) => { _debounce.Stop(); await SearchAsync(); };

        if (item is null)
        {
            NeedDate.SelectedDate = DateTime.Today;
        }
        else
        {
            Heading.Text = "Editar item";
            Choose(new ProductOption(item.ProductId, item.ProductCode, item.ProductDescription, item.Unit, null));
            Quantity.Text = Items.FormatQuantity(item.QuantityMilli).Replace(".", "");
            UnitPrice.Text = Money.Format(item.UnitPriceCents);
            if (Dates.IsIsoDate(item.NeedDate)) NeedDate.SelectedDate = Dates.ToDate(item.NeedDate).ToDateTime(TimeOnly.MinValue);
            Equipment.Text = item.Equipment ?? "";
            BrandModel.Text = item.BrandModel;
            UseLocation.Text = item.UseLocation;
            UseDescription.Text = item.UseDescription;
            if (item.PhotoUrl is not null) { PhotoName.Text = "Foto atual mantida."; RemovePhoto.Visibility = Visibility.Visible; }
        }
        Loaded += (_, _) => { if (_product is null) ProductSearch.Focus(); else Quantity.Focus(); };
    }

    // ---- Produto ----

    private void OnSearchChanged(object sender, TextChangedEventArgs e)
    {
        _debounce.Stop();
        _debounce.Start();
    }

    private async Task SearchAsync()
    {
        var q = ProductSearch.Text.Trim();
        var version = ++_searchVersion;
        if (q.Length < Items.MinProductSearch)
        {
            Results.Visibility = Visibility.Collapsed;
            SearchHint.Text = "Digite ao menos 3 letras do código ou da descrição.";
            return;
        }
        try
        {
            var found = await ApiClient.Current.GetAsync<List<ProductOption>>($"/requisicoes/{_requisitionId}/produtos?q={Uri.EscapeDataString(q)}") ?? [];
            if (version != _searchVersion) return; // chegou uma busca mais nova
            Results.ItemsSource = found;
            Results.Visibility = found.Count > 0 ? Visibility.Visible : Visibility.Collapsed;
            SearchHint.Text = found.Count == 0 ? "Nenhum produto ativo encontrado para esta empresa. Peça o cadastro a Compras." : "Escolha o produto na lista.";
        }
        catch (ApiException ex)
        {
            SearchHint.Text = ex.Message;
        }
    }

    private void OnPick(object sender, SelectionChangedEventArgs e)
    {
        if (Results.SelectedItem is ProductOption product) Choose(product);
    }

    private void Choose(ProductOption product)
    {
        _product = product;
        ChosenTitle.Text = $"{product.Code} · {product.Description}";
        ChosenInfo.Text = product.ReferencePriceCents is { } price ? $"Unidade: {product.Unit} · preço de referência {Fmt.Money(price)}" : $"Unidade: {product.Unit}";
        QuantityLabel.Text = $"Quantidade ({product.Unit})";
        // O valor estimado é sempre digitado por quem pede (pedido de 08/12/2026): o preço de
        // referência do catálogo aparece só como informação, acima.
        Chosen.Visibility = Visibility.Visible;
        SearchPanel.Visibility = Visibility.Collapsed;
        ProductError.Text = "";
    }

    private void OnChangeProduct(object sender, RoutedEventArgs e)
    {
        _product = null;
        Chosen.Visibility = Visibility.Collapsed;
        SearchPanel.Visibility = Visibility.Visible;
        Results.SelectedItem = null;
        ProductSearch.Focus();
    }

    // ---- Foto ----

    private void OnPickPhoto(object sender, RoutedEventArgs e)
    {
        var dialog = new OpenFileDialog { Filter = "Fotos (*.png;*.jpg;*.jpeg;*.webp)|*.png;*.jpg;*.jpeg;*.webp", Title = "Escolher foto do item" };
        if (dialog.ShowDialog(this) != true) return;
        PhotoError.Text = "";
        var info = new FileInfo(dialog.FileName);
        if (info.Length > Items.PhotoMaxBytes) { PhotoError.Text = "A foto precisa ter até 5 MB."; return; }
        var bytes = File.ReadAllBytes(dialog.FileName);
        var type = Items.SniffImageType(bytes);
        if (type is null) { PhotoError.Text = "O arquivo não parece ser uma foto PNG, JPG ou WebP."; return; }
        _photo = (bytes, info.Name, type);
        _removePhoto = false;
        PhotoName.Text = info.Name;
        RemovePhoto.Visibility = Visibility.Visible;
    }

    private void OnRemovePhoto(object sender, RoutedEventArgs e)
    {
        _photo = null;
        _removePhoto = _item?.PhotoUrl is not null;
        PhotoName.Text = _removePhoto ? "A foto será removida ao salvar." : "";
        RemovePhoto.Visibility = Visibility.Collapsed;
    }

    // ---- Salvar ----

    private void ShowErrors(IReadOnlyDictionary<string, string> errors)
    {
        ProductError.Text = errors.GetValueOrDefault("product") ?? "";
        QuantityError.Text = errors.GetValueOrDefault("quantity") ?? "";
        UnitPriceError.Text = errors.GetValueOrDefault("unitPrice") ?? "";
        NeedDateError.Text = errors.GetValueOrDefault("needDate") ?? "";
        EquipmentError.Text = errors.GetValueOrDefault("equipment") ?? "";
        BrandModelError.Text = errors.GetValueOrDefault("brandModel") ?? "";
        UseLocationError.Text = errors.GetValueOrDefault("useLocation") ?? "";
        UseDescriptionError.Text = errors.GetValueOrDefault("useDescription") ?? "";
        PhotoError.Text = errors.GetValueOrDefault("photo") ?? "";
    }

    private async void OnSave(object sender, RoutedEventArgs e)
    {
        FormError.Text = "";
        var needDate = NeedDate.SelectedDate is { } d ? Dates.ToIso(DateOnly.FromDateTime(d)) : "";
        var input = new ItemInput(_product?.Id.ToString(), Quantity.Text, UnitPrice.Text, needDate, Equipment.Text, BrandModel.Text, UseLocation.Text, UseDescription.Text);
        var check = Items.Validate(input, Dates.TodayIso(), _product?.Unit);
        ShowErrors(check.Errors);
        if (!check.Ok) { FormError.Text = "Confira os campos destacados."; return; }

        var fields = new Dictionary<string, string>
        {
            ["itemId"] = _item?.Id.ToString() ?? "",
            ["productId"] = input.ProductId!,
            ["quantity"] = input.Quantity!,
            ["unitPrice"] = input.UnitPrice!,
            ["needDate"] = input.NeedDate!,
            ["equipment"] = input.Equipment!,
            ["brandModel"] = input.BrandModel!,
            ["useLocation"] = input.UseLocation!,
            ["useDescription"] = input.UseDescription!,
            ["removePhoto"] = _removePhoto ? "1" : "",
        };

        Save.IsEnabled = false;
        try
        {
            var result = await ApiClient.Current.PostFormAsync($"/requisicoes/{_requisitionId}/itens", fields, _photo);
            if (result.Ok) { DialogResult = true; return; }
            if (result.Errors is { Count: > 0 } errors) ShowErrors(errors);
            FormError.Text = result.Message ?? "Não foi possível salvar o item.";
        }
        catch (ApiException ex)
        {
            FormError.Text = ex.Message;
        }
        finally
        {
            Save.IsEnabled = true;
        }
    }
}
