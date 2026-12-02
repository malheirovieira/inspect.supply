using InspectSupply.Domain.Requisicoes;

namespace InspectSupply.Domain.Tests;

// Administrador vale tudo (decisão de 02/12/2026), menos aprovar o próprio pedido.
public class AdminAccessTests
{
    private static readonly Guid Eng = Guid.NewGuid(), Bag = Guid.NewGuid();
    private static readonly Guid Ti = Guid.NewGuid(), Manutencao = Guid.NewGuid();

    [Fact]
    public void Admin_pede_compra_e_recebe_em_todas_as_empresas_e_aprova_em_todos_os_setores()
    {
        var admin = Access.ForAdmin([Eng, Bag, Eng], [Ti, Manutencao]);
        Assert.Equal(2, admin.Units.Count);
        Assert.True(admin.CanBuyIn(Bag));
        Assert.True(admin.CanReceiveIn(Eng));
        Assert.True(Access.CanRequestIn(admin, Eng, Ti, [Eng]));
        var (gestor, diretor) = Access.ApprovalDepartments(admin);
        Assert.Equal([Ti, Manutencao], gestor);
        Assert.Equal([Ti, Manutencao], diretor);
    }

    [Fact]
    public void Admin_tem_opcoes_de_criar_em_toda_empresa_com_setor()
    {
        var admin = Access.ForAdmin([Eng, Bag], [Ti]);
        var opcoes = Access.RequestOptions(admin,
            [new UnitOption(Eng, "EngeBag", "ENG", true), new UnitOption(Bag, "Bag Cleaner", "BAG", true)],
            [new DepartmentOption(Ti, "T.I.", true, [Eng, Bag])]);
        Assert.Equal(2, opcoes.Count);
    }

    [Fact]
    public void Admin_nao_aprova_o_proprio_pedido()
    {
        var eu = Guid.NewGuid();
        var admin = Access.ForAdmin([Eng], [Ti]);
        Assert.False(Access.AwaitsMyApproval(Status.EmAprovacao, Stage.Gestor, eu, Ti, eu, admin));
        Assert.True(Access.AwaitsMyApproval(Status.EmAprovacao, Stage.Gestor, Guid.NewGuid(), Ti, eu, admin));
    }
}
