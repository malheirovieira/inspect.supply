using InspectSupply.Domain.Contracts;
using InspectSupply.Domain.Empresas;

namespace InspectSupply.Domain.Setores;

// Cadastros › Setores (pedido de 07/12/2026). As mesmas regras na janela e na API, herdadas
// de lib/requisicoes/setup.ts (validateDepartment e cleanDepartmentMembers, versão web):
// nome de 2 a 80 caracteres, ao menos uma empresa do grupo e só as pessoas com alguma marcação.
public static class Setores
{
    public const int MinNome = 2;
    public const int MaxNome = 80;

    public static Cadastro.Resultado<SetorDados> Validar(SetorDados d)
    {
        var erros = new Dictionary<string, string>();
        var nome = Cadastro.Texto(d.Nome);
        if (nome is null || nome.Length < MinNome || nome.Length > MaxNome) erros["nome"] = $"Informe o nome do setor ({MinNome} a {MaxNome} caracteres).";
        var empresas = (d.Empresas ?? []).Where(id => id != Guid.Empty).Distinct().ToList();
        if (empresas.Count == 0) erros["empresas"] = "Marque ao menos uma empresa em que o setor existe.";
        var valor = new SetorDados(nome ?? "", d.Ativo, empresas, LimparPessoas(d.Pessoas));
        return new Cadastro.Resultado<SetorDados>(erros.Count == 0 ? valor : null, erros);
    }

    // Uma linha por pessoa (a primeira vale); linha sem nenhuma marcação não é gravada.
    public static IReadOnlyList<MembroSetor> LimparPessoas(IEnumerable<MembroSetor>? linhas) =>
        (linhas ?? []).Where(p => p is not null && p.UsuarioId != Guid.Empty && (p.Criar || p.VerSetor || p.Gestor))
            .DistinctBy(p => p.UsuarioId).ToList();

    // Sem gestor, a requisição do setor vai direto à Diretoria (Lifecycle.SubmissionRoute).
    public const string AvisoSemGestor = "Sem gestor, as requisições deste setor vão direto para a Diretoria da empresa.";
}
