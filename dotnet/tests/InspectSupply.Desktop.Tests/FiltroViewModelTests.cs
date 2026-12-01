using InspectSupply.Desktop.ViewModels;
using InspectSupply.Domain.Contracts;
using InspectSupply.Domain.Filtros;

namespace InspectSupply.Desktop.Tests;

public class FiltroViewModelTests
{
    private sealed class ApiFalsa
    {
        public List<FiltroSalvoDto> Salvos { get; } = [];
        public List<SalvarFiltroRequest> Criados { get; } = [];
        public List<(Guid Id, SalvarFiltroRequest Req)> Atualizados { get; } = [];
        public List<Guid> Excluidos { get; } = [];

        public FiltroViewModel.Api Api() => new(
            _ => Task.FromResult<IReadOnlyList<FiltroSalvoDto>>(Salvos.ToList()),
            req =>
            {
                Criados.Add(req);
                var id = Guid.NewGuid();
                Salvos.Add(new FiltroSalvoDto(id, req.Nome, req.Condicoes, "Eu", true));
                return Task.FromResult(ActionResult.Success(id));
            },
            (id, req) => { Atualizados.Add((id, req)); return Task.FromResult(ActionResult.Success(id)); },
            id => { Excluidos.Add(id); Salvos.RemoveAll(s => s.Id == id); return Task.FromResult(ActionResult.Success(id)); });
    }

    private static FiltroViewModel Criar(ApiFalsa api, IReadOnlyList<Condicao>? atuais = null) =>
        new(Filtros.TelaPedido, "Pedido de compra", atuais ?? [], null, api.Api());

    [Fact]
    public async Task Carrega_salvos_e_selecionar_traz_as_condicoes()
    {
        var api = new ApiFalsa();
        var salvo = new FiltroSalvoDto(Guid.NewGuid(), "Compradas", [new Condicao("status", Operadores.Igual, "COMPRADA")], "Ana", false);
        api.Salvos.Add(salvo);
        var vm = Criar(api);
        await vm.CarregarAsync();
        Assert.Single(vm.Salvos);

        vm.Selecionado = salvo;
        Assert.Equal("Compradas", vm.Nome);
        var linha = Assert.Single(vm.Linhas);
        Assert.Equal("status", linha.Campo.Id);
        Assert.Equal("COMPRADA", linha.Opcao?.Valor);
        Assert.False(vm.PodeExcluir); // criado por outra pessoa, sem ser admin
    }

    [Fact]
    public void Aplicar_converte_data_e_valor_digitados()
    {
        var vm = Criar(new ApiFalsa());
        IReadOnlyList<Condicao>? aplicado = null;
        vm.Aplicou += (c, _) => aplicado = c;

        var data = vm.Linhas[0];
        data.Campo = Filtros.CamposRequisicoes.First(c => c.Id == "enviada");
        data.Valor = "01/11/2026";
        data.Valor2 = "30/11/2026";
        vm.AdicionarCondicaoCommand.Execute(null);
        var total = vm.Linhas[1];
        total.Campo = Filtros.CamposRequisicoes.First(c => c.Id == "total");
        total.Operador = total.Operadores.First(o => o.Valor == Operadores.APartir);
        total.Valor = "1.500,00";

        vm.AplicarCommand.Execute(null);
        Assert.NotNull(aplicado);
        Assert.Equal(new Condicao("enviada", Operadores.Entre, "2026-11-01", "2026-11-30"), aplicado![0]);
        Assert.Equal(new Condicao("total", Operadores.APartir, "150000", null), aplicado[1]);
    }

    [Fact]
    public void Data_invalida_mostra_erro_e_nao_aplica()
    {
        var vm = Criar(new ApiFalsa());
        var aplicou = false;
        vm.Aplicou += (_, _) => aplicou = true;
        var linha = vm.Linhas[0];
        linha.Campo = Filtros.CamposRequisicoes.First(c => c.Id == "previsao");
        linha.Operador = linha.Operadores.First(o => o.Valor == Operadores.Igual);
        linha.Valor = "2026-11-30";
        vm.AplicarCommand.Execute(null);
        Assert.False(aplicou);
        Assert.Equal("Use datas no formato dd/mm/aaaa em Previsão.", vm.Erro);
    }

    [Fact]
    public async Task Salvar_exige_nome_cria_e_depois_atualiza()
    {
        var api = new ApiFalsa();
        var vm = Criar(api, [new Condicao("empresa", Operadores.Contem, "Engebag")]);
        await vm.SalvarCommand.ExecuteAsync(null);
        Assert.Equal("Dê um nome ao filtro (pelo menos 2 caracteres).", vm.Erro);

        vm.Nome = "Engebag";
        await vm.SalvarCommand.ExecuteAsync(null);
        var criado = Assert.Single(api.Criados);
        Assert.Equal(Filtros.TelaPedido, criado.Tela);
        Assert.Equal("Engebag", vm.Selecionado?.Nome);
        Assert.True(vm.PodeExcluir);

        await vm.SalvarCommand.ExecuteAsync(null);    // agora atualiza o selecionado
        Assert.Single(api.Atualizados);
        await vm.SalvarComoNovoCommand.ExecuteAsync(null);
        Assert.Equal(2, api.Criados.Count);
    }

    [Fact]
    public async Task Excluir_e_limpar()
    {
        var api = new ApiFalsa();
        var vm = Criar(api, [new Condicao("empresa", Operadores.Contem, "Engebag")]);
        vm.Nome = "Engebag";
        await vm.SalvarCommand.ExecuteAsync(null);
        await vm.ExcluirCommand.ExecuteAsync(null);
        Assert.Single(api.Excluidos);
        Assert.Empty(vm.Salvos);
        Assert.Null(vm.Selecionado);

        IReadOnlyList<Condicao>? aplicado = null;
        vm.Aplicou += (c, _) => aplicado = c;
        vm.LimparFiltroCommand.Execute(null);
        Assert.Empty(aplicado!);
    }

    [Fact]
    public void Tela_da_lista_guarda_o_filtro_e_resume()
    {
        var tela = new TelaRequisicoesViewModel(Views.ListMode.PurchaseQueue);
        var recarregou = 0;
        tela.PediuAtualizacao += () => recarregou++;
        Assert.Equal(Filtros.TelaPedido, tela.Tela);
        tela.AplicarFiltro([new Condicao("status", Operadores.Igual, "COMPRADA"), new Condicao("empresa", Operadores.Contem, "Eng")], null);
        Assert.True(tela.TemFiltro);
        Assert.Equal("2 condições", tela.ResumoFiltro);
        Assert.Equal(1, recarregou);
        tela.AplicarFiltro([new Condicao("status", Operadores.Igual, "COMPRADA")], "Compradas");
        Assert.Equal("Compradas", tela.ResumoFiltro);
        tela.AplicarFiltro([], "x");
        Assert.False(tela.TemFiltro);
        Assert.Null(tela.NomeFiltro);
    }
}
