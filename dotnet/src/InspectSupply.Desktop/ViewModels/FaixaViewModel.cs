using CommunityToolkit.Mvvm.ComponentModel;
using CommunityToolkit.Mvvm.Input;

namespace InspectSupply.Desktop.ViewModels;

// Faixa de ícones dos módulos (pedido de 01/12/2026):
// - um clique num módulo abre a faixa por cima da tela; ela fecha ao escolher uma tela,
//   ao clicar fora ou ao clicar de novo no mesmo módulo;
// - dois cliques fixam a faixa aberta (e, se já estiver fixa, recolhem);
// - o ^ no fim da linha faz o mesmo que os dois cliques.
// O módulo só aparece selecionado (aba encostada na faixa) enquanto a faixa está à vista.
public sealed partial class FaixaViewModel : ObservableObject
{
    public FaixaViewModel(IReadOnlyList<ModuloMenuViewModel> modulos)
    {
        Modulos = modulos;
        _modulo = modulos[0];
    }

    public IReadOnlyList<ModuloMenuViewModel> Modulos { get; }

    // Módulo cuja faixa aparece (a última escolhida).
    [ObservableProperty]
    private ModuloMenuViewModel _modulo;

    [ObservableProperty]
    [NotifyPropertyChangedFor(nameof(Dica))]
    private bool _fixa;

    [ObservableProperty]
    private bool _flutuante;

    public string Dica => Fixa ? "Recolher a faixa de ícones" : "Fixar a faixa de ícones";

    partial void OnModuloChanged(ModuloMenuViewModel value) => AtualizarSelecao();
    partial void OnFixaChanged(bool value) => AtualizarSelecao();
    partial void OnFlutuanteChanged(bool value) => AtualizarSelecao();

    private void AtualizarSelecao()
    {
        var visivel = Fixa || Flutuante;
        foreach (var m in Modulos) m.Selecionado = visivel && ReferenceEquals(m, Modulo);
    }

    // Um clique no nome do módulo.
    [RelayCommand]
    private void Selecionar(ModuloMenuViewModel? modulo)
    {
        if (modulo is null) return;
        if (!Fixa) Flutuante = !(Flutuante && ReferenceEquals(modulo, Modulo));
        Modulo = modulo;
    }

    // Dois cliques no nome do módulo (ou o ^): fixa ou recolhe.
    [RelayCommand]
    private void AlternarFixa(ModuloMenuViewModel? modulo)
    {
        if (modulo is not null) Modulo = modulo;
        Fixa = !Fixa;
        Flutuante = false;
    }

    // Tela escolhida, clique fora, pesquisa ou perfil: a faixa flutuante some.
    [RelayCommand]
    public void Fechar() => Flutuante = false;
}
