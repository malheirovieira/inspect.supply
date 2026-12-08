using System.Windows;
using System.Windows.Controls.Primitives;
using System.Windows.Input;
using InspectSupply.Desktop.ViewModels;

namespace InspectSupply.Desktop.Views.Shell;

// Quem abre a ficha de uma requisição (a lista de Requisições chama por aqui).
public interface IAbreRequisicao
{
    void AbrirRequisicao(Guid id);
}

// Janela principal do SUPPLY. A lógica está no ShellViewModel; aqui fica só o que é da
// janela do Windows: minimizar, fechar, abrir o menu do perfil e as janelas modais antigas
// (ficha da requisição e troca de senha), que saem nas próximas fases.
public partial class MainWindow : Window, IAbreRequisicao
{
    private readonly ShellViewModel _vm;
    private readonly CancellationTokenSource _parar = new();

    public event Action? SaiuDaConta;

    public MainWindow(ShellViewModel vm)
    {
        InitializeComponent();
        DataContext = _vm = vm;
        vm.PediuRequisicao += AbrirRequisicao;
        vm.EscolherFoto = EscolherFoto;
        vm.PediuJanelaFiltro += AbrirJanelaFiltro;
        vm.PediuJanelaPerfil += AbrirJanelaPerfil;
        vm.PediuJanelaCadastro += AbrirJanelaCadastro;
        vm.PediuJanelaUsuario += AbrirJanelaUsuario;
        vm.PediuJanelaSetor += AbrirJanelaSetor;
        vm.SaiuDaConta += () => { _podeFechar = true; SaiuDaConta?.Invoke(); };
        Loaded += (_, _) =>
        {
            _ = vm.VigiarAvisosAsync(_parar.Token);
            _ = vm.VigiarPermissoesAsync(_parar.Token);
            _ = vm.EmpresaMenu.CarregarAsync();
        };
        // Voltou para o SUPPLY (inclusive ao fechar uma ficha): confere se as permissões mudaram.
        Activated += (_, _) => _ = vm.AtualizarPermissoesAsync();
        // Visual: a aba ativa sempre fica à vista na linha de abas.
        vm.Abas.PropertyChanged += (_, e) =>
        {
            if (e.PropertyName == nameof(GerenciadorAbas.Ativa) && vm.Abas.Ativa is { } aba)
                Dispatcher.BeginInvoke(() => (ChipsAbas.ItemContainerGenerator.ContainerFromItem(aba) as FrameworkElement)?.BringIntoView(),
                    System.Windows.Threading.DispatcherPriority.Loaded);
        };
        Closed += (_, _) =>
        {
            _parar.Cancel();
            vm.Encerrar();
            // Janela fechada não atende mais os pedidos do ViewModel.
            vm.PediuRequisicao -= AbrirRequisicao;
            vm.PediuJanelaFiltro -= AbrirJanelaFiltro;
            vm.PediuJanelaPerfil -= AbrirJanelaPerfil;
            vm.PediuJanelaCadastro -= AbrirJanelaCadastro;
            vm.PediuJanelaUsuario -= AbrirJanelaUsuario;
            vm.PediuJanelaSetor -= AbrirJanelaSetor;
        };
    }

    public void AbrirRequisicao(Guid id)
    {
        new RequisitionWindow(id) { Owner = this }.ShowDialog();
        _ = _vm.AtualizarAvisosAsync();
    }

    // Janelas de filtros abertas, uma por tela.
    private readonly Dictionary<string, Dialogos.FiltroWindow> _filtros = [];

    private void AbrirJanelaFiltro(FiltroViewModel filtro)
    {
        if (_filtros.TryGetValue(filtro.Tela, out var aberta))
        {
            if (aberta.WindowState == WindowState.Minimized) aberta.WindowState = WindowState.Normal;
            aberta.Activate();
            return;
        }
        var janela = new Dialogos.FiltroWindow(filtro) { Owner = this };
        _filtros[filtro.Tela] = janela;
        janela.Closed += (_, _) => _filtros.Remove(filtro.Tela);
        janela.Show();
    }

    // Meu perfil: uma janela só (pedir de novo traz a aberta para a frente).
    private Dialogos.PerfilWindow? _perfil;

    private void AbrirJanelaPerfil(PerfilViewModel perfil)
    {
        if (_perfil is { } aberta)
        {
            if (aberta.WindowState == WindowState.Minimized) aberta.WindowState = WindowState.Normal;
            aberta.Activate();
            return;
        }
        _perfil = new Dialogos.PerfilWindow(perfil) { Owner = this };
        _perfil.Closed += (_, _) => _perfil = null;
        _perfil.Show();
    }

    // "Dados da empresa", "Nova empresa" e "Grupo empresarial": uma janela de cada (pedir de novo traz a aberta).
    private readonly Dictionary<string, Dialogos.CadastroEmpresaWindow> _cadastros = [];

    private void AbrirJanelaCadastro(CadastroEmpresaViewModel cadastro)
    {
        if (_cadastros.TryGetValue(cadastro.Titulo, out var aberta))
        {
            if (aberta.WindowState == WindowState.Minimized) aberta.WindowState = WindowState.Normal;
            aberta.Activate();
            return;
        }
        var janela = new Dialogos.CadastroEmpresaWindow(cadastro) { Owner = this };
        _cadastros[cadastro.Titulo] = janela;
        janela.Closed += (_, _) => _cadastros.Remove(cadastro.Titulo);
        janela.Show();
    }

    // Ficha do usuário (Cadastros › Usuários): uma janela por pessoa e uma de "Novo usuário".
    private readonly Dictionary<string, Dialogos.CadastroUsuarioWindow> _usuarios = [];

    private void AbrirJanelaUsuario(CadastroUsuarioViewModel ficha)
    {
        if (_usuarios.TryGetValue(ficha.Chave, out var aberta))
        {
            if (aberta.WindowState == WindowState.Minimized) aberta.WindowState = WindowState.Normal;
            aberta.Activate();
            return;
        }
        var janela = new Dialogos.CadastroUsuarioWindow(ficha) { Owner = this };
        _usuarios[ficha.Chave] = janela;
        janela.Closed += (_, _) => _usuarios.Remove(ficha.Chave);
        janela.Show();
    }

    // Ficha do setor (Cadastros › Setores): uma janela por setor e uma de "Novo setor".
    private readonly Dictionary<string, Dialogos.CadastroSetorWindow> _setores = [];

    private void AbrirJanelaSetor(CadastroSetorViewModel ficha)
    {
        if (_setores.TryGetValue(ficha.Chave, out var aberta))
        {
            if (aberta.WindowState == WindowState.Minimized) aberta.WindowState = WindowState.Normal;
            aberta.Activate();
            return;
        }
        var janela = new Dialogos.CadastroSetorWindow(ficha) { Owner = this };
        _setores[ficha.Chave] = janela;
        janela.Closed += (_, _) => _setores.Remove(ficha.Chave);
        janela.Show();
    }

    // Janela do Windows para escolher a foto do perfil (PNG, JPG ou WEBP).
    private FotoEscolhida? EscolherFoto()
    {
        var dialogo = new Microsoft.Win32.OpenFileDialog
        {
            Title = "Escolher foto de perfil",
            Filter = "Imagens (PNG, JPG, WEBP)|*.png;*.jpg;*.jpeg;*.webp",
        };
        // Abre sobre a janela ativa (normalmente a do Meu perfil).
        var dona = Application.Current.Windows.OfType<Window>().FirstOrDefault(w => w.IsActive) ?? this;
        if (dialogo.ShowDialog(dona) != true) return null;
        try
        {
            var info = new System.IO.FileInfo(dialogo.FileName);
            // Arquivo grande demais não é lido: o ViewModel recusa pelo tamanho.
            var bytes = info.Length > Domain.Perfil.Perfil.MaxBytesFoto
                ? new byte[Domain.Perfil.Perfil.MaxBytesFoto + 1]
                : System.IO.File.ReadAllBytes(dialogo.FileName);
            return new FotoEscolhida(bytes, info.Name);
        }
        catch (System.IO.IOException) { return null; }
        catch (UnauthorizedAccessException) { return null; }
    }

    private void OnMinimizar(object sender, RoutedEventArgs e) => WindowState = WindowState.Minimized;

    // Ao abrir a pesquisa, o cursor vai direto para o campo.
    private void OnPesquisaVisivel(object sender, DependencyPropertyChangedEventArgs e)
    {
        if (e.NewValue is true)
            Dispatcher.BeginInvoke(() => { CampoPesquisa.Focus(); Keyboard.Focus(CampoPesquisa); }, System.Windows.Threading.DispatcherPriority.Input);
    }


    // A roda do mouse rola a linha de abas na horizontal.
    private void OnRodaAbas(object sender, MouseWheelEventArgs e)
    {
        RolagemAbas.ScrollToHorizontalOffset(RolagemAbas.HorizontalOffset - e.Delta);
        e.Handled = true;
    }

    private void OnMaximizar(object sender, RoutedEventArgs e) =>
        WindowState = WindowState == WindowState.Maximized ? WindowState.Normal : WindowState.Maximized;

    private void OnFechar(object sender, RoutedEventArgs e) => Close();

    // X, Alt+F4 ou fechar pela barra de tarefas: primeiro pergunta (fechar o SUPPLY ou sair da
    // conta). A pergunta é do ViewModel; aqui só seguramos o fechamento até a resposta.
    private bool _podeFechar;

    // Fechamento pedido pelo próprio app (sessão expirada, saída da conta): não pergunta.
    public void FecharSemPerguntar()
    {
        _podeFechar = true;
        Close();
    }

    protected override async void OnClosing(System.ComponentModel.CancelEventArgs e)
    {
        base.OnClosing(e);
        if (_podeFechar || e.Cancel) return;
        e.Cancel = true;
        if (WindowState == WindowState.Minimized) WindowState = WindowState.Normal;
        if (!await _vm.PerguntarSaidaAsync()) return;
        _podeFechar = true;
        Close();
    }
}
