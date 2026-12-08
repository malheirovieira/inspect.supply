using System.Globalization;
using InspectSupply.Domain.Common;
using InspectSupply.Domain.Requisicoes;

namespace InspectSupply.Domain.Filtros;

// Janela de filtros (estilo TOTVS): cada tela tem campos filtráveis; um filtro é uma lista
// de condições (campo, operador, valor[, valor2]) que pode ser salva com um nome e fica
// disponível para todos os usuários da empresa (tabela public.saved_filters).
// Os valores ficam normalizados: data em ISO (aaaa-mm-dd), valor em centavos, lista pelo código.

public enum TipoCampo { Lista, Texto, Data, Valor }

public sealed record OpcaoFiltro(string Valor, string Rotulo);

public sealed record CampoFiltro(string Id, string Rotulo, TipoCampo Tipo, IReadOnlyList<OpcaoFiltro> Opcoes);

public sealed record Condicao(string Campo, string Operador, string? Valor, string? Valor2 = null);

public static class Operadores
{
    public const string Igual = "igual";
    public const string Diferente = "diferente";
    public const string Contem = "contem";
    public const string Entre = "entre";
    public const string APartir = "a_partir";
    public const string Ate = "ate";

    public static IReadOnlyList<string> Para(TipoCampo tipo) => tipo switch
    {
        TipoCampo.Lista => [Igual, Diferente],
        TipoCampo.Texto => [Contem, Igual],
        TipoCampo.Data => [Entre, Igual, APartir, Ate],
        TipoCampo.Valor => [Entre, APartir, Ate],
        _ => [],
    };

    public static string Rotulo(string operador, TipoCampo tipo) => operador switch
    {
        Igual => "igual a",
        Diferente => "diferente de",
        Contem => "contém",
        Entre => "entre",
        APartir => tipo == TipoCampo.Valor ? "a partir de" : "a partir de",
        Ate => "até",
        _ => operador,
    };

    public static bool PrecisaSegundoValor(string operador) => operador == Entre;
}

public static class Filtros
{
    public const int MaxCondicoes = 10;
    public const int MinNome = 2;
    public const int MaxNome = 60;
    public const int MaxTexto = 100;

    // Telas com janela de filtros (as listas de Requisições usam os mesmos campos).
    public const string TelaSolicitacao = "compras/solicitacao-de-compra";
    public const string TelaPedido = "compras/pedido-de-compra";
    public const string TelaAprovacao = "compras/aprovacao-de-compras";
    public const string TelaConferencia = "recebimento/conferencia-fisica";
    // Pedido de 08/12/2026.
    public const string TelaPendentes = "compras/pedidos-pendentes";
    public const string TelaRecusados = "compras/pedidos-recusados";
    public const string TelaEntregas = "compras/acompanhamento-de-entregas";

    public static readonly IReadOnlyList<CampoFiltro> CamposRequisicoes =
    [
        new("status", "Status", TipoCampo.Lista, Status.All.Select(s => new OpcaoFiltro(s, Status.Label(s))).ToList()),
        new("empresa", "Empresa", TipoCampo.Texto, []),
        new("setor", "Setor", TipoCampo.Texto, []),
        new("solicitante", "Solicitante", TipoCampo.Texto, []),
        new("enviada", "Enviada em", TipoCampo.Data, []),
        new("previsao", "Previsão", TipoCampo.Data, []),
        new("total", "Total estimado", TipoCampo.Valor, []),
    ];

    public static readonly IReadOnlyDictionary<string, IReadOnlyList<CampoFiltro>> Telas = new Dictionary<string, IReadOnlyList<CampoFiltro>>
    {
        [TelaSolicitacao] = CamposRequisicoes,
        [TelaPedido] = CamposRequisicoes,
        [TelaAprovacao] = CamposRequisicoes,
        [TelaConferencia] = CamposRequisicoes,
        [TelaPendentes] = CamposRequisicoes,
        [TelaRecusados] = CamposRequisicoes,
        [TelaEntregas] = CamposRequisicoes,
    };

    public static bool TelaValida(string? tela) => tela is not null && Telas.ContainsKey(tela);

    public static string? ValidarNome(string? nome)
    {
        var texto = (nome ?? "").Trim();
        if (texto.Length < MinNome) return "Dê um nome ao filtro (pelo menos 2 caracteres).";
        if (texto.Length > MaxNome) return $"Use até {MaxNome} caracteres no nome.";
        return null;
    }

    // Confere campo, operador e valores de cada condição. Devolve a mensagem de erro ou null.
    public static string? Validar(IReadOnlyList<CampoFiltro> campos, IReadOnlyList<Condicao>? condicoes)
    {
        if (condicoes is null || condicoes.Count == 0) return null;
        if (condicoes.Count > MaxCondicoes) return $"Use no máximo {MaxCondicoes} condições.";
        foreach (var c in condicoes)
        {
            var campo = campos.FirstOrDefault(x => x.Id == c.Campo);
            if (campo is null) return "Campo de filtro inválido.";
            if (!Operadores.Para(campo.Tipo).Contains(c.Operador)) return $"Operador inválido para {campo.Rotulo}.";
            if (ValorInvalido(campo, c.Valor)) return $"Informe um valor válido para {campo.Rotulo}.";
            if (Operadores.PrecisaSegundoValor(c.Operador))
            {
                if (ValorInvalido(campo, c.Valor2)) return $"Informe os dois valores de {campo.Rotulo}.";
                if (campo.Tipo == TipoCampo.Data && string.CompareOrdinal(c.Valor, c.Valor2) > 0) return $"Em {campo.Rotulo}, a primeira data deve ser anterior à segunda.";
                if (campo.Tipo == TipoCampo.Valor && long.Parse(c.Valor!, CultureInfo.InvariantCulture) > long.Parse(c.Valor2!, CultureInfo.InvariantCulture))
                    return $"Em {campo.Rotulo}, o primeiro valor deve ser menor que o segundo.";
            }
        }
        return null;
    }

    private static bool ValorInvalido(CampoFiltro campo, string? valor) => campo.Tipo switch
    {
        TipoCampo.Lista => valor is null || campo.Opcoes.All(o => o.Valor != valor),
        TipoCampo.Texto => string.IsNullOrWhiteSpace(valor) || valor.Trim().Length > MaxTexto,
        TipoCampo.Data => !Dates.IsIsoDate(valor),
        TipoCampo.Valor => !long.TryParse(valor, NumberStyles.None, CultureInfo.InvariantCulture, out var v) || v < 0,
        _ => true,
    };

    // Data digitada como dd/mm/aaaa -> ISO (ou null se inválida).
    public static string? LerDataBr(string? texto)
    {
        return DateOnly.TryParseExact((texto ?? "").Trim(), ["dd/MM/yyyy", "d/M/yyyy"], CultureInfo.InvariantCulture, DateTimeStyles.None, out var data)
            ? Dates.ToIso(data)
            : null;
    }

    // Valor digitado em reais ("1.234,56") -> centavos como texto (ou null).
    public static string? LerValor(string? texto) =>
        Money.Parse(texto) is { } centavos && centavos >= 0 ? centavos.ToString(CultureInfo.InvariantCulture) : null;

    // Texto para mostrar um valor guardado (data dd/mm/aaaa, valor R$, rótulo da lista).
    public static string Exibir(CampoFiltro campo, string? valor) => campo.Tipo switch
    {
        TipoCampo.Data when Dates.IsIsoDate(valor) => Dates.Br(valor!),
        TipoCampo.Valor when long.TryParse(valor, NumberStyles.None, CultureInfo.InvariantCulture, out var v) => Money.Format(v, currency: true),
        TipoCampo.Lista => campo.Opcoes.FirstOrDefault(o => o.Valor == valor)?.Rotulo ?? valor ?? "",
        _ => valor ?? "",
    };

    // Resumo legível: "Status igual a Comprada", "Enviada em entre 01/11/2026 e 30/11/2026".
    public static string Descrever(IReadOnlyList<CampoFiltro> campos, Condicao c)
    {
        var campo = campos.FirstOrDefault(x => x.Id == c.Campo);
        if (campo is null) return c.Campo;
        var texto = $"{campo.Rotulo} {Operadores.Rotulo(c.Operador, campo.Tipo)} {Exibir(campo, c.Valor)}";
        return Operadores.PrecisaSegundoValor(c.Operador) ? $"{texto} e {Exibir(campo, c.Valor2)}" : texto;
    }
}
