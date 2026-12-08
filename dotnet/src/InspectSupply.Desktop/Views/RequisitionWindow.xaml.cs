using System.Diagnostics;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using InspectSupply.Desktop.Services;
using InspectSupply.Domain.Contracts;
using InspectSupply.Domain.Requisicoes;

namespace InspectSupply.Desktop.Views;

public sealed class ItemView(RequisitionItemRow item)
{
    public RequisitionItemRow Item { get; } = item;
    public string QuantityText => Fmt.Quantity(Item.QuantityMilli);
    public string ReceivedText => Item.ReceivedMilli == 0 ? "—" : Fmt.Quantity(Item.ReceivedMilli);
    public string UnitPriceText => Fmt.Money(Item.UnitPriceCents);
    public string PurchasePriceText => Fmt.Money(Item.PurchaseUnitPriceCents);
    public string TotalText => Fmt.Money(Items.LineTotal(Item.QuantityMilli, Item.PurchaseUnitPriceCents ?? Item.UnitPriceCents));
    public string NeedText => Fmt.Day(Item.NeedDate);
    public string UseText => $"{Item.UseLocation} · {Item.UseDescription}";
}

// Uma etapa na ficha, com o tom do selo pela situação.
public sealed class EtapaView(EtapaLinha etapa)
{
    public string Nome => etapa.Nome;
    public string Situacao => etapa.Situacao;
    public string Detalhe => etapa.Detalhe ?? "";
    public string QuemQuando => etapa.Quem is null && etapa.Quando is null ? "" : $"{etapa.Quem ?? "—"} · {Fmt.When(etapa.Quando)}";
    private (System.Windows.Media.Brush Fore, System.Windows.Media.Brush Back) Tom => etapa.Situacao switch
    {
        Etapas.Concluida => Fmt.Tone(Status.Concluida),
        Etapas.Atual => Fmt.Tone(Status.EmAprovacao),
        Etapas.Recusada or Etapas.Devolvida or Etapas.Cancelada => Fmt.Tone(Status.Recusada),
        _ => Fmt.Tone(Status.Rascunho),
    };
    public System.Windows.Media.Brush Fore => Tom.Fore;
    public System.Windows.Media.Brush Back => Tom.Back;
}

// Ficha da requisição. Os botões vêm do que a API diz que a pessoa pode fazer
// agora (Editable, Approvable, BuyerActions, ReceiverActions); cada ação é
// conferida de novo no servidor.
public partial class RequisitionWindow : Window
{
    private readonly Guid _id;
    private RequisitionDetail? _detail;

    public RequisitionWindow(Guid id)
    {
        InitializeComponent();
        _id = id;
        Loaded += async (_, _) => await ReloadAsync();
    }

    private async Task ReloadAsync()
    {
        try
        {
            _detail = await ApiClient.Current.GetAsync<RequisitionDetail>($"/requisicoes/{_id}");
        }
        catch (ApiException ex)
        {
            Loading.Text = ex.Message;
            return;
        }
        if (_detail is null)
        {
            Loading.Text = "Requisição não encontrada ou você não tem acesso a ela.";
            Body.Visibility = Visibility.Collapsed;
            Loading.Visibility = Visibility.Visible;
            return;
        }
        Render(_detail);
        Loading.Visibility = Visibility.Collapsed;
        Body.Visibility = Visibility.Visible;
    }

    private void Render(RequisitionDetail d)
    {
        Title = $"{d.Number ?? "Rascunho"} - Inspect Supply";
        Number.Text = d.Number ?? "Rascunho";
        var tone = Fmt.Tone(d.Status);
        Badge.Background = tone.Back;
        BadgeText.Foreground = tone.Fore;
        BadgeText.Text = Fmt.StatusLabel(d.Status, d.Stage);
        Subtitle.Text = $"{d.UnitName} ({d.UnitPrefix}) · {d.DepartmentName} · solicitada por {d.RequesterName}";
        // Em aprovação com total da compra preenchido = nova aprovação por compra acima do aprovado.
        var step = Lifecycle.StepText(d.Status, d.Stage, reapproval: d.PurchaseTotalCents is not null);
        // Recusada ou devolvida: o motivo aparece logo abaixo do status.
        var ultima = d.Events.LastOrDefault(e => e.ToStatus == d.Status);
        var motivo = d.Status is Status.Recusada or Status.Devolvida && ultima is not null
            ? Etapas.Motivo(new EventoEtapa(ultima.FromStatus, ultima.ToStatus, ultima.Stage, ultima.Reason, ultima.ActorName, ultima.CreatedAt, ultima.Message))
            : null;
        StepText.Text = step is null ? "" : motivo is null ? $"Etapa: {step}" : $"Etapa: {step}. Motivo: {motivo}";
        StepText.Foreground = tone.Fore;
        StepText.Visibility = step is null ? Visibility.Collapsed : Visibility.Visible;

        Estimated.Text = Fmt.Money(d.EstimatedTotalCents);
        Approved.Text = Fmt.Money(d.ApprovedTotalCents);
        Purchased.Text = Fmt.Money(d.PurchaseTotalCents);
        DatesText.Text = string.Join("\n", new[]
        {
            $"Criada: {Fmt.When(d.CreatedAt)}",
            d.SubmittedAt is null ? null : $"Enviada: {Fmt.When(d.SubmittedAt)}",
            d.PurchaseDate is null ? null : $"Compra: {Fmt.Day(d.PurchaseDate)}",
            d.ForecastDate is null ? null : $"Previsão: {Fmt.Day(d.ForecastDate)}",
            d.ArrivalDate is null ? null : $"Chegada: {Fmt.Day(d.ArrivalDate)}",
        }.Where(l => l is not null));

        ItemsGrid.ItemsSource = d.Items.Select(i => new ItemView(i)).ToList();
        NoItems.Visibility = d.Items.Count == 0 ? Visibility.Visible : Visibility.Collapsed;
        ItemTools.Visibility = d.Editable ? Visibility.Visible : Visibility.Collapsed;

        Notes.Text = d.Notes;
        Notes.IsReadOnly = !d.Editable;
        SaveNotes.Visibility = d.Editable ? Visibility.Visible : Visibility.Collapsed;
        NotesError.Text = "";
        History.ItemsSource = d.Events.Reverse().ToList();
        StagesList.ItemsSource = (d.Etapas ?? []).Select(e => new EtapaView(e)).ToList();

        BuildActions(d);
    }

    private void BuildActions(RequisitionDetail d)
    {
        Actions.Children.Clear();
        void Add(string label, Func<Task> run, string? style = null)
        {
            var button = new Button { Content = label, Margin = new Thickness(0, 0, 8, 8) };
            if (style is not null) button.Style = (Style)FindResource(style);
            button.Click += async (_, _) =>
            {
                button.IsEnabled = false;
                try { await run(); }
                catch (ApiException ex) { Warn(ex.Message); }
                finally { button.IsEnabled = true; }
            };
            Actions.Children.Add(button);
        }

        if (d.Editable) Add(d.Status == Status.Devolvida ? "Reenviar" : "Enviar requisição", SendAsync, "Primary");
        if (d.Deletable) Add("Excluir rascunho", DeleteAsync, "DangerButton");
        if (d.Approvable)
        {
            // Etapa que a pessoa está vendo: se outra pessoa decidir antes, a API avisa.
            Add("Aprovar", ApproveAsync, "Primary");
            Add("Devolver para correção", () => ReasonActionAsync("Devolver para correção", "O que o solicitante precisa corrigir? Ele ajusta e envia de novo.", $"/requisicoes/{d.Id}/reprovar", d.Stage));
            Add("Recusar", () => ReasonActionAsync("Recusar requisição", "Por que a requisição será recusada? O pedido é encerrado e não chega a Compras.", $"/requisicoes/{d.Id}/recusar", d.Stage), "DangerButton");
        }
        foreach (var action in d.BuyerActions)
        {
            var label = BuyerAction.Labels[action];
            switch (action)
            {
                case BuyerAction.Comprar: Add(label, PurchaseAsync, "Primary"); break;
                case BuyerAction.Devolver: Add(label, () => ReasonActionAsync(label, "O que o solicitante precisa ajustar?", $"/requisicoes/{d.Id}/devolver")); break;
                case BuyerAction.Cancelar: Add(label, () => ReasonActionAsync(label, "Por que a requisição será cancelada?", $"/requisicoes/{d.Id}/cancelar"), "DangerButton"); break;
                case BuyerAction.Reabrir: Add(label, () => ReasonActionAsync(label, "Por que a requisição será reaberta?", $"/requisicoes/{d.Id}/reabrir")); break;
                case BuyerAction.AlterarPrevisao: Add(label, ForecastAsync); break;
            }
        }
        foreach (var action in d.ReceiverActions)
        {
            if (action == ReceiverAction.Receber) Add(ReceiverAction.Labels[action], ReceiveAsync, "Primary");
            else Add(ReceiverAction.Labels[action], () => ReasonActionAsync("Desfazer último recebimento", "Por que o recebimento será desfeito?", $"/requisicoes/{d.Id}/desfazer-recebimento"), "DangerButton");
        }
        Actions.Visibility = Actions.Children.Count > 0 ? Visibility.Visible : Visibility.Collapsed;
    }

    // ---- Resultado das ações ----

    private void Warn(string message) => MessageBox.Show(this, message, "Inspect Supply", MessageBoxButton.OK, MessageBoxImage.Warning);

    // closeOnSuccess fecha a ficha depois da ação (a lista se atualiza ao fechar);
    // com announce, mostra antes a mensagem de sucesso (ex.: o número da requisição enviada).
    private async Task<bool> ApplyAsync(ActionResult result, bool closeOnSuccess = false, bool announce = false)
    {
        if (!result.Ok)
        {
            Warn(result.Message ?? "Não foi possível concluir.");
            await ReloadAsync();
            return false;
        }
        if (closeOnSuccess)
        {
            if (announce && !string.IsNullOrEmpty(result.Message)) MessageBox.Show(this, result.Message, "Inspect Supply", MessageBoxButton.OK, MessageBoxImage.Information);
            Close();
            return true;
        }
        await ReloadAsync();
        if (!string.IsNullOrEmpty(result.Message)) MessageBox.Show(this, result.Message, "Inspect Supply", MessageBoxButton.OK, MessageBoxImage.Information);
        return true;
    }

    // ---- Solicitante ----

    private async Task SendAsync()
    {
        if (MessageBox.Show(this, "Enviar a requisição? Depois de enviada, ela só volta a ser editada se for devolvida.", "Enviar requisição",
                MessageBoxButton.OKCancel, MessageBoxImage.Question) != MessageBoxResult.OK) return;
        // Enviada, a ficha fecha sozinha e a lista mostra o número novo (pedido de 08/12/2026).
        await ApplyAsync(await ApiClient.Current.PostAsync($"/requisicoes/{_id}/enviar"), closeOnSuccess: true, announce: true);
    }

    private async Task DeleteAsync()
    {
        if (MessageBox.Show(this, "Excluir este rascunho? Os itens e as fotos também serão apagados.", "Excluir rascunho",
                MessageBoxButton.OKCancel, MessageBoxImage.Warning) != MessageBoxResult.OK) return;
        await ApplyAsync(await ApiClient.Current.DeleteAsync($"/requisicoes/{_id}"), closeOnSuccess: true);
    }

    private async void OnSaveNotes(object sender, RoutedEventArgs e)
    {
        SaveNotes.IsEnabled = false;
        try
        {
            var result = await ApiClient.Current.PutAsync($"/requisicoes/{_id}/observacao", new NotesRequest(Notes.Text));
            if (!result.Ok) NotesError.Text = result.Errors?.GetValueOrDefault("notes") ?? result.Message ?? "";
            else { NotesError.Text = ""; await ReloadAsync(); }
        }
        catch (ApiException ex) { Warn(ex.Message); }
        finally { SaveNotes.IsEnabled = true; }
    }

    private async void OnAddItem(object sender, RoutedEventArgs e) => await EditItemAsync(null);
    private async void OnEditItem(object sender, RoutedEventArgs e) => await EditItemAsync((ItemsGrid.SelectedItem as ItemView)?.Item ?? (_detail?.Items.Count == 1 ? _detail.Items[0] : null), requireSelection: true);
    private async void OnItemDoubleClick(object sender, MouseButtonEventArgs e) { if (_detail?.Editable == true && ItemsGrid.SelectedItem is ItemView v) await EditItemAsync(v.Item); }

    private async Task EditItemAsync(RequisitionItemRow? item, bool requireSelection = false)
    {
        if (_detail is null) return;
        if (requireSelection && item is null) { Warn("Selecione um item da lista."); return; }
        if (new ItemDialog(_detail.Id, item) { Owner = this }.ShowDialog() == true) await ReloadAsync();
    }

    private async void OnRemoveItem(object sender, RoutedEventArgs e)
    {
        if (ItemsGrid.SelectedItem is not ItemView view) { Warn("Selecione um item da lista."); return; }
        if (MessageBox.Show(this, $"Remover o item {view.Item.ProductCode}?", "Remover item", MessageBoxButton.OKCancel, MessageBoxImage.Question) != MessageBoxResult.OK) return;
        try { await ApplyAsync(await ApiClient.Current.DeleteAsync($"/requisicoes/{_id}/itens/{view.Item.Id}")); }
        catch (ApiException ex) { Warn(ex.Message); }
    }

    private void OnPhoto(object sender, RoutedEventArgs e)
    {
        if ((sender as Button)?.Tag is string url && Uri.TryCreate(url, UriKind.Absolute, out var uri) && uri.Scheme == Uri.UriSchemeHttps)
            Process.Start(new ProcessStartInfo(uri.ToString()) { UseShellExecute = true });
    }

    // ---- Aprovação ----

    private async Task ApproveAsync()
    {
        var stage = _detail?.Stage;
        var destino = stage == Stage.Gestor ? "enviar para a aprovação da diretoria" : "liberar para Compras";
        if (MessageBox.Show(this, $"Aprovar {_detail?.Number} e {destino}?", "Aprovar", MessageBoxButton.OKCancel, MessageBoxImage.Question) != MessageBoxResult.OK) return;
        // Decidida, a ficha fecha sozinha e a fila se atualiza (pedido de 08/12/2026).
        await ApplyAsync(await ApiClient.Current.PostAsync($"/requisicoes/{_id}/aprovar", new DecisionRequest(stage)), closeOnSuccess: true, announce: true);
    }

    // Devolver, recusar, cancelar, reabrir e desfazer: todos pedem um motivo. stage: a etapa
    // vista na tela, nas decisões da aprovação; decidida (devolvida ou recusada), a ficha fecha.
    private async Task ReasonActionAsync(string title, string prompt, string path, string? stage = null)
    {
        var dialog = new ReasonDialog(title, prompt, async reason => await ApiClient.Current.PostAsync(path, new ReasonRequest(reason, stage))) { Owner = this };
        if (dialog.ShowDialog() == true) await ApplyAsync(dialog.Result!, closeOnSuccess: stage is not null, announce: stage is not null);
        // Fechou sem concluir (ex.: outra pessoa já decidiu): a ficha mostra a situação atual.
        else await ReloadAsync();
    }

    // ---- Compras ----

    private async Task ForecastAsync()
    {
        var dialog = new ReasonDialog("Alterar previsão", "Por que a previsão de chegada mudou?",
            null, withDate: "Nova previsão de chegada", initialDate: _detail?.ForecastDate) { Owner = this };
        dialog.SubmitWithDate = async (date, reason) => await ApiClient.Current.PostAsync($"/requisicoes/{_id}/previsao", new ForecastRequest(date, reason));
        if (dialog.ShowDialog() == true) await ApplyAsync(dialog.Result!);
    }

    private async Task PurchaseAsync()
    {
        if (_detail is null) return;
        var dialog = new PurchaseDialog(_detail) { Owner = this };
        if (dialog.ShowDialog() == true) await ApplyAsync(dialog.Result!);
    }

    // ---- Recebimento ----

    private async Task ReceiveAsync()
    {
        if (_detail is null) return;
        var dialog = new ReceiptDialog(_detail) { Owner = this };
        if (dialog.ShowDialog() == true) await ApplyAsync(dialog.Result!);
    }
}
