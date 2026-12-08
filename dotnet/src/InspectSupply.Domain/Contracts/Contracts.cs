namespace InspectSupply.Domain.Contracts;

// Contratos JSON entre a API (InspectSupply.Api) e o app desktop. Dinheiro em
// centavos, quantidade em milésimos, dia em AAAA-MM-DD, instante em ISO 8601.

// ---- Resultado de ação (mesmo formato das Server Actions da versão web) ----
public sealed record ActionResult(bool Ok, Guid? Id = null, string? Message = null, IReadOnlyDictionary<string, string>? Errors = null)
{
    public static ActionResult Success(Guid id, string? message = null) => new(true, id, message);
    public static ActionResult Fail(string message, IReadOnlyDictionary<string, string>? errors = null) => new(false, null, message, errors);
}

// ---- Autenticação ----
public sealed record LoginRequest(string Email, string Password);
public sealed record RefreshRequest(string RefreshToken);
public sealed record RecoverRequest(string Email);
// CurrentPassword: exigida fora do primeiro acesso (troca pelo Meu perfil).
public sealed record ChangePasswordRequest(string NewPassword, string? CurrentPassword = null);

// Filtros salvos (janela de filtros): compartilhados com todos os usuários da empresa.
public sealed record FiltroSalvoDto(Guid Id, string Nome, IReadOnlyList<InspectSupply.Domain.Filtros.Condicao> Condicoes, string CriadoPor, bool PodeEditar);
public sealed record SalvarFiltroRequest(string Tela, string Nome, IReadOnlyList<InspectSupply.Domain.Filtros.Condicao> Condicoes);

// Resposta do Meu perfil (nome de exibição efetivo e URL da foto).
public sealed record ProfileResult(bool Ok, string? Error, string DisplayName, string? AvatarUrl);
public sealed record TokenResponse(string AccessToken, string RefreshToken, int ExpiresIn);

// Sessão + o que a pessoa pode ver no menu (o servidor decide de novo em cada ação).
public sealed record MeResponse(
    Guid UserId, Guid CompanyId, string CompanyName, string Role, string Name, string DisplayName, string Email,
    string? AvatarUrl, bool MustChangePassword, bool CanRequest, bool IsApprover, bool IsBuyer, bool IsReceiver,
    IReadOnlyList<string>? Departments = null,
    // Telas e ações que a pessoa pode usar ("compras.requisicoes:INCLUIR"); null = API antiga.
    IReadOnlyList<string>? Permissoes = null);

// ---- Requisições ----
public sealed record RequisitionRow(
    Guid Id, string? Number, string Status, string? Stage, string UnitName, string UnitPrefix, string DepartmentName,
    string RequesterName, bool Mine, int ItemCount, long EstimatedTotalCents, DateTimeOffset CreatedAt,
    DateTimeOffset? SubmittedAt, string? ForecastDate,
    // Entregas: data da compra e da última chegada. Recusados: quem decidiu, quando e o motivo
    // (a etapa da recusa vem em Stage). Pedido de 08/12/2026.
    string? PurchaseDate = null, string? ArrivalDate = null,
    string? DecisionBy = null, DateTimeOffset? DecisionAt = null, string? DecisionReason = null);

public sealed record RequisitionItemRow(
    Guid Id, Guid ProductId, string ProductCode, string ProductDescription, string Unit, long QuantityMilli, long ReceivedMilli,
    long UnitPriceCents, long? PurchaseUnitPriceCents, string NeedDate, string? Equipment, string BrandModel,
    string UseLocation, string UseDescription, string? PhotoUrl);

// Stage e Reason: etapa e motivo da decisão (migration 0010); vazios nos eventos antigos.
public sealed record RequisitionEventRow(long Id, string? ActorName, string? FromStatus, string ToStatus, string Message, DateTimeOffset CreatedAt,
    string? Stage = null, string? Reason = null);

// Ficha + o que QUEM ESTÁ VENDO pode fazer nela agora.
public sealed record RequisitionDetail(
    Guid Id, string? Number, string Status, string? Stage, Guid RequesterId, Guid BusinessUnitId, Guid DepartmentId,
    string UnitName, string UnitPrefix, string DepartmentName, string RequesterName, bool Mine, string Notes,
    long EstimatedTotalCents, long? ApprovedTotalCents, long? PurchaseTotalCents, DateTimeOffset CreatedAt,
    DateTimeOffset? SubmittedAt, string? PurchaseDate, string? ForecastDate, string? ArrivalDate,
    IReadOnlyList<RequisitionItemRow> Items, IReadOnlyList<RequisitionEventRow> Events,
    bool Editable, bool Deletable, bool Approvable, IReadOnlyList<string> BuyerActions, IReadOnlyList<string> ReceiverActions,
    // Etapas concluídas, a atual e as próximas (Requisicoes/Etapas.cs).
    IReadOnlyList<Requisicoes.EtapaLinha>? Etapas = null);

public sealed record DepartmentChoice(Guid Id, string Name);
public sealed record RequestOptionDto(Guid UnitId, string UnitName, string UnitPrefix, IReadOnlyList<DepartmentChoice> Departments);

public sealed record ProductOption(Guid Id, string Code, string Description, string Unit, long? ReferencePriceCents);

public sealed record CreateDraftRequest(Guid BusinessUnitId, Guid DepartmentId);
public sealed record NotesRequest(string Notes);
// Stage: a etapa que a pessoa viu na tela, nas decisões da aprovação (se mudou, já decidiram).
public sealed record ReasonRequest(string Reason, string? Stage = null);
public sealed record DecisionRequest(string? Stage = null);
public sealed record PurchaseRequest(string PurchaseDate, string ForecastDate, Dictionary<Guid, string> Prices);
public sealed record ForecastRequest(string ForecastDate, string Reason);
public sealed record ReceiptRequest(string ReceivedOn, Dictionary<Guid, string> Quantities);

// ---- Avisos do sino ----
public sealed record NotificationRow(Guid Id, string Type, string Title, string Message, string? Link, DateTimeOffset CreatedAt, bool Read);

// ---- Empresas do grupo e grupo empresarial (botão da empresa na barra) ----
public sealed record EmpresaResumo(Guid Id, int? Codigo, string RazaoSocial, string NomeFantasia, string Sigla, string? Cnpj);
public sealed record EmpresasResponse(string Grupo, Guid? SelecionadaId, IReadOnlyList<EmpresaResumo> Empresas, bool PodeEditar);
public sealed record SelecionarEmpresaRequest(Guid EmpresaId);
public sealed record EnderecoDados(string? Cep, string? Rua, string? Numero, string? Bairro, string? Cidade, string? Uf);
public sealed record EmpresaDados(
    int? Codigo, string RazaoSocial, string NomeFantasia, string Sigla, string? Cnpj, string? InscricaoEstadual,
    EnderecoDados Endereco, string? Telefone, string? Email);
public sealed record GrupoDados(
    string Nome, string? RazaoSocial, string? Cnpj, string? InscricaoEstadual, EnderecoDados Endereco, string? Telefone, string? Email);

// ---- Usuários e permissões (Cadastros › Usuários, pedido de 03/12/2026; só ADMIN) ----
public sealed record UsuarioLinha(
    Guid Id, string Nome, string Email, string Papel, bool Ativo, bool TrocarSenha, DateTimeOffset? UltimoAcesso, int Empresas, int Setores,
    int Ajustes = 0);   // permissões de tela que diferem do grupo
// Permissões das Requisições (especificação, seção 3): por empresa do grupo e por setor.
// Diretoria: aprova a segunda etapa das requisições da empresa, em todos os setores (04/12/2026).
public sealed record PermissaoEmpresa(Guid EmpresaId, bool Pedir, bool Comprar, bool Receber, bool Diretoria = false);
public sealed record PermissaoSetor(Guid SetorId, bool Criar, bool VerSetor, bool Gestor);
// Papel = o grupo (ADMIN, BUYER, REQUESTER). Telas: as ações marcadas ("tela:ACAO"); a API grava
// só o que difere do grupo. null = o padrão do grupo.
public sealed record UsuarioDados(
    string Nome, string Email, string Papel, bool Ativo, IReadOnlyList<PermissaoEmpresa> Empresas, IReadOnlyList<PermissaoSetor> Setores,
    IReadOnlyList<string>? Telas = null);
// Senha definida pelo administrador; ExigirTroca pede uma nova no próximo acesso.
public sealed record SenhaUsuarioRequest(string Senha, bool ExigirTroca);
public sealed record OpcaoEmpresa(Guid Id, int? Codigo, string Nome, string Sigla, bool Ativa);
public sealed record OpcaoSetor(Guid Id, string Nome, string Empresas, bool Ativo);
// Ficha para a janela: os dados (null num usuário novo), todas as empresas e setores do grupo,
// se é a própria pessoa (não se desativa nem tira o próprio papel de administrador).
public sealed record UsuarioFicha(
    Guid? Id, UsuarioDados? Dados, IReadOnlyList<OpcaoEmpresa> Empresas, IReadOnlyList<OpcaoSetor> Setores, bool EuMesmo, DateTimeOffset? UltimoAcesso);
// SenhaTemporaria: só ao cadastrar e ao gerar nova senha; aparece uma vez e não é gravada.
public sealed record UsuarioSalvo(
    bool Ok, Guid? Id = null, string? Message = null, IReadOnlyDictionary<string, string>? Errors = null, string? SenhaTemporaria = null);

// ---- Setores (Cadastros › Setores, pedido de 07/12/2026; só ADMIN) ----
// Linha da lista: siglas das empresas ligadas, quantas pessoas e o nome dos gestores.
public sealed record SetorLinha(Guid Id, string Nome, string Empresas, bool Ativo, int Pessoas, string Gestores);
// Quem participa do setor e o que faz nele (as mesmas permissões da ficha do usuário).
public sealed record MembroSetor(Guid UsuarioId, bool Criar, bool VerSetor, bool Gestor);
public sealed record SetorDados(string Nome, bool Ativo, IReadOnlyList<Guid> Empresas, IReadOnlyList<MembroSetor> Pessoas);
public sealed record OpcaoPessoa(Guid Id, string Nome, string Email, string Papel, bool Ativa);
// Ficha para a janela: os dados (null num setor novo), as empresas do grupo e as pessoas.
public sealed record SetorFicha(Guid? Id, SetorDados? Dados, IReadOnlyList<OpcaoEmpresa> Empresas, IReadOnlyList<OpcaoPessoa> Pessoas);
public sealed record SetorSalvo(bool Ok, Guid? Id = null, string? Message = null, IReadOnlyDictionary<string, string>? Errors = null);
