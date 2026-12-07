using InspectSupply.Domain.Requisicoes;

namespace InspectSupply.Domain.Tests;

// Administrador vale tudo (decisões de 02 e 03/12/2026), inclusive aprovar o próprio pedido e
// agir nas requisições dos outros.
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
        var (gestor, diretoria) = Access.ApprovalScopes(admin);
        Assert.Equal([Ti, Manutencao], gestor);
        Assert.Equal([Eng, Bag], diretoria);   // Diretoria em todas as empresas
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
    public void Admin_aprova_o_proprio_pedido_e_os_outros_nao()
    {
        var eu = Guid.NewGuid();
        var admin = Access.ForAdmin([Eng], [Ti]);
        Assert.True(Access.AwaitsMyApproval(Status.EmAprovacao, Stage.Gestor, eu, Ti, Eng, eu, admin, admin: true));
        Assert.True(Access.AwaitsMyApproval(Status.EmAprovacao, Stage.Gestor, Guid.NewGuid(), Ti, Eng, eu, admin, admin: true));
        // Gestor comum continua sem aprovar o próprio pedido.
        Assert.False(Access.AwaitsMyApproval(Status.EmAprovacao, Stage.Gestor, eu, Ti, Eng, eu, admin));
        // Sempre duas pessoas: o administrador que aprovou como gestor não aprova pela Diretoria.
        Assert.True(Access.AwaitsMyApproval(Status.EmAprovacao, Stage.Diretor, Guid.NewGuid(), Ti, Eng, eu, admin, admin: true));
        Assert.False(Access.AwaitsMyApproval(Status.EmAprovacao, Stage.Diretor, Guid.NewGuid(), Ti, Eng, eu, admin, admin: true, managerApproverId: eu));

        var pedido = new RequisitionState(Status.EmAprovacao, Stage.Gestor, eu, new RequesterRole(false, false), true, 1, 50_000, null, false);
        var ctx = new LifecycleContext("2026-12-03", new Limits(10_000, 100_000));
        Assert.True(Lifecycle.Decide(pedido, new Actor(eu, IsManager: true, IsAdmin: true), new LifecycleAction.Aprovar(), ctx).Ok);
        Assert.False(Lifecycle.Decide(pedido, new Actor(eu, IsManager: true), new LifecycleAction.Aprovar(), ctx).Ok);
    }

    [Fact]
    public void Admin_edita_envia_e_exclui_a_requisicao_de_outra_pessoa()
    {
        var eu = Guid.NewGuid();
        var outro = Guid.NewGuid();
        Assert.True(Lifecycle.CanEdit(Status.Rascunho, outro, eu, admin: true));
        Assert.True(Lifecycle.CanDelete(Status.Rascunho, outro, eu, admin: true));
        Assert.False(Lifecycle.CanEdit(Status.Rascunho, outro, eu));
        Assert.False(Lifecycle.CanDelete(Status.AguardandoCompra, outro, eu, admin: true));   // depois de enviada, não se exclui

        var rascunho = new RequisitionState(Status.Rascunho, null, outro, new RequesterRole(false, false), true, 1, 5_000, null, false);
        var ctx = new LifecycleContext("2026-12-03", new Limits(10_000, 100_000));
        Assert.True(Lifecycle.Decide(rascunho, new Actor(eu, CanCreate: true, IsAdmin: true), new LifecycleAction.Enviar(), ctx).Ok);
        Assert.False(Lifecycle.Decide(rascunho, new Actor(eu, CanCreate: true), new LifecycleAction.Enviar(), ctx).Ok);
    }
}
