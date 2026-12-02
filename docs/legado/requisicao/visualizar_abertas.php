<?php
session_start();
include 'config.php'; // Sua conexão PDO $pdo_mysql

// Verifica se o usuário está logado
if (!isset($_SESSION['usuario_id'])) {
    header("Location: login_email.php");
    exit;
}

$usuario_id = $_SESSION['usuario_id'];
$nome_usuario = isset($_SESSION['nome']) ? $_SESSION['nome'] : '';

// --- PASSO 1: Descobrir o nome do departamento do usuário logado ---
$nome_meu_departamento = '';
try {
    $stmtDept = $pdo_mysql->prepare("
        SELECT d.nome 
        FROM usuarios u
        INNER JOIN departamentos d ON u.departamento_id = d.id
        WHERE u.id = :id
    ");
    $stmtDept->execute(array('id' => $usuario_id));
    $rowDept = $stmtDept->fetch(PDO::FETCH_ASSOC);
    if ($rowDept) {
        $nome_meu_departamento = $rowDept['nome'];
    }
} catch (PDOException $e) {
    // Erro silencioso ou log
}

// --- PASSO 2: Verificar a empresa do usuário ('e', 'b' ou 'eb') ---
$podeFiltrarEmpresa = false; 
$empresaUsuario = '';        

try {
    $stmtPermissao = $pdo_mysql->prepare("SELECT empresa FROM usuarios WHERE id = :id");
    $stmtPermissao->execute(array('id' => $usuario_id));
    $dadosUsuario = $stmtPermissao->fetch(PDO::FETCH_ASSOC);
    
    if ($dadosUsuario) {
        $empresaUsuario = $dadosUsuario['empresa']; // 'e', 'b' ou 'eb'
        
        // Se for 'eb', habilita o filtro visual no HTML
        if ($empresaUsuario === 'eb') {
            $podeFiltrarEmpresa = true;
        }
    }
} catch (PDOException $e) { }

// Recebe o filtro da URL (apenas se for 'eb')
$filtroEmpresa = '';
if ($podeFiltrarEmpresa && isset($_GET['filtro_empresa']) && !empty($_GET['filtro_empresa'])) {
    $filtroEmpresa = $_GET['filtro_empresa'];
}

// Filtros de busca visuais
$idBusca = '';
if (isset($_GET['id_busca'])) {
    $idBusca = preg_replace('/^[A-Za-z]+-/', '', $_GET['id_busca']);
}
$itemBusca = '';
if (isset($_GET['item_busca']) && $_GET['item_busca'] !== '') {
    $itemBusca = trim($_GET['item_busca']);
}

// Paginação
$limite = 10;
$pagina = isset($_GET['pagina']) && is_numeric($_GET['pagina']) ? (int)$_GET['pagina'] : 1;
$offset = ($pagina - 1) * $limite;

// --- LÓGICA DE PERMISSÃO EXTRA POR ID (IDs 5, 24, 35) ---
$regra_extra_ids = "";

if ($usuario_id == 5) {
    // ID 5: T.I., FINANCEIRO, COMPRAS, EXPEDIÇÃO
    $regra_extra_ids = " OR (r.status = 'Aberto' AND r.departamento IN ('T.I.', 'Financeiro', 'Compras', 'Expedição')) ";
} 
elseif ($usuario_id == 24) {
    // ID 24: RH, TST
    $regra_extra_ids = " OR (r.status = 'Aberto' AND r.departamento IN ('RH', 'TST')) ";
} 
elseif ($usuario_id == 35) {
    // ID 35: Operacional, Manutenção, PCP, Processo, Qualidade, Recepção
    $regra_extra_ids = " OR (r.status = 'Aberto' AND r.departamento IN ('Operacional', 'Manutenção', 'PCP', 'Processo', 'Qualidade', 'Recepção')) ";
}
// ------------------------------------------------

// Construção da Query
try {
    
    // Início da cláusula WHERE (Lógica de permissão de visualização)
    $sql_base = "FROM requisicao r
                 LEFT JOIN requisicao_itens i ON r.id = i.id_requisicao
                 WHERE (
                    -- 1: Minhas requisições (excluindo status finais para não poluir, ou conforme regra de negócio)
                    (r.solicitante = :solicitante1 AND r.status NOT IN ('Cancelado', 'Comprado', 'Concluido', 'Rascunho', 'Parcial'))
                    
                    OR
                    
                    -- 2: Sou o dono do ID (apenas Aberto)
                    (r.id_usuario = :usuario_id AND r.status = 'Aberto')
                    
                    OR
                    
                    -- 3: Meu nome no solicitante (apenas Aberto)
                    (r.solicitante = :solicitante2 AND r.status = 'Aberto')

                    OR 

                    -- 4: Meu Departamento (apenas Aberto)
                    (r.departamento = :meu_departamento AND r.status = 'Aberto')
                    
                    " . $regra_extra_ids . " -- 5: Regras especiais por ID
                 )";

    $params = array(
        'solicitante1'     => $nome_usuario,
        'usuario_id'       => $usuario_id,
        'solicitante2'     => $nome_usuario,
        'meu_departamento' => $nome_meu_departamento
    );

    // --- APLICAÇÃO DA REGRA DE EMPRESA (e, b, eb) ---
    // Esta regra é adicionada com AND fora dos parênteses principais,
    // ou seja, ela restringe TODOS os resultados acima.
    
    if ($empresaUsuario === 'e') {
        // Usuário 'e' só vê Engebag
        $sql_base .= " AND r.empresa = 'Engebag'";
    }
    elseif ($empresaUsuario === 'b') {
        // Usuário 'b' só vê BagCleaner
        $sql_base .= " AND r.empresa = 'BagCleaner'";
    }
    elseif ($empresaUsuario === 'eb') {
        // Usuário 'eb' vê tudo, a menos que filtre manualmente na tela
        if (!empty($filtroEmpresa)) {
            $sql_base .= " AND r.empresa = :filtro_empresa";
            $params['filtro_empresa'] = $filtroEmpresa;
        }
    } else {
        // Segurança: Se não tiver empresa definida, não vê nada (ou ajusta conforme necessidade)
        $sql_base .= " AND 1=0"; 
    }

    // Busca por ID (Digitado no filtro)
    if (!empty($idBusca)) {
        $sql_base .= " AND r.id LIKE :id";
        $params['id'] = "%$idBusca%";
    }
    // Busca por Item (Digitado no filtro)
    if (!empty($itemBusca)) {
        $sql_base .= " AND i.nome_produto LIKE :item";
        $params['item'] = "%" . $itemBusca . "%";
    }

    // 1. Consulta de contagem total (para paginação)
    $sql_conta = "SELECT COUNT(DISTINCT r.id) " . $sql_base;
    $stmt_conta = $pdo_mysql->prepare($sql_conta);
    $stmt_conta->execute($params);
    $total_registros = $stmt_conta->fetchColumn();
    $total_paginas = ceil($total_registros / $limite);

    // 2. Consulta paginada (Dados)
    $sql_paginada = "SELECT DISTINCT r.id, r.data_requisicao, r.departamento, r.empresa, r.solicitante, r.status, r.manutencao, r.manutencao_nome
                          " . $sql_base . "
                          ORDER BY r.data_requisicao DESC
                          LIMIT $limite OFFSET $offset";
                          
    $stmt = $pdo_mysql->prepare($sql_paginada);
    $stmt->execute($params);
    $requisicoes = $stmt->fetchAll(PDO::FETCH_ASSOC);

} catch (PDOException $e) {
    die("Erro ao buscar requisições: " . $e->getMessage());
}
?>
<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Abertas</title>
  <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css" rel="stylesheet" />
  <link href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.3/font/bootstrap-icons.css" rel="stylesheet">
  <style>
    body {
      background: linear-gradient(135deg, #003680, #09194eff);
      min-height: 100vh;
      color: white;
    }
    .container {
      margin-top: 40px;
    }
    .table {
      background: white;
      color: black;
      border-radius: 10px;
      overflow: hidden;
    }
    .form-select {
      max-width: 250px;
    }
    /* Estilos do Modal */
    .modal-body .text-dark { color: #212529 !important; }
    .modal-body .text-danger { color: #dc3545 !important; }
    #historico-conteudo { word-wrap: break-word; overflow-wrap: break-word; }
    #historico-conteudo .list-group-item { white-space: normal; }
  </style>
</head>
<body>
  <nav class="navbar navbar-expand-lg navbar-dark  shadow">
    <div class="container-fluid">
      <a class="navbar-brand" href="#"> Requisições</a>
      <button class="navbar-toggler" type="button" data-bs-toggle="collapse" data-bs-target="#navbarNav">
        <span class="navbar-toggler-icon"></span>
      </button>
    </div>
  </nav>
<div class="container">
  <h2 class="mb-4">Em Aberto - <?= htmlspecialchars($nome_meu_departamento) ?></h2>

  <form method="GET" class="mb-4" >
    <div class="row align-items-end">
        <div class="col-md-2 mt-2">
            <label for="id_busca" class="form-label">Buscar por ID:</label>
            <input type="text" name="id_busca" id="id_busca" class="form-control" 
                   value="<?php echo isset($_GET['id_busca']) ? htmlspecialchars($_GET['id_busca']) : ''; ?>">
        </div>
        
        <div class="col-md-3 mt-2">
            <label for="item_busca" class="form-label">Buscar por Nome do Item:</label>
            <input type="text" name="item_busca" id="item_busca" class="form-control" 
                   value="<?php echo isset($_GET['item_busca']) ? htmlspecialchars($_GET['item_busca']) : ''; ?>">
        </div>

        <?php if ($podeFiltrarEmpresa): ?>
        <div class="col-md-3 mt-2">
            <label for="filtro_empresa" class="form-label">Filtrar Empresa:</label>
            <select name="filtro_empresa" id="filtro_empresa" class="form-select">
                <option value="">Todas (Engebag + Bag)</option>
                <option value="Engebag" <?php echo ($filtroEmpresa === 'Engebag') ? 'selected' : ''; ?>>Engebag</option>
                <option value="BagCleaner" <?php echo ($filtroEmpresa === 'BagCleaner') ? 'selected' : ''; ?>>Bag Cleaner</option>
            </select>
        </div>
        <?php endif; ?>
        
        <div class="col-md-4 mt-2">
            <a href="minhas_requisicoes.php" class="btn btn-secondary me-2">Voltar</a>
            <button type="submit" class="btn btn-primary">Filtrar</button>
        </div>
    </div>
  </form>

  <?php if (count($requisicoes) === 0): ?>
    <div class="alert alert-info bg-light text-dark">
      Nenhuma requisição encontrada.
    </div>
  <?php else: ?>
    <table class="table table-striped table-hover">
      <thead>
        <tr>
          <th>Número</th>
          <th>Data</th>
          <th>Empresa</th>
          <th>Solicitante</th>
          <th>Ações</th>
        </tr>
      </thead>
      <tbody>
        <?php foreach ($requisicoes as $req): ?>
          <tr>
            <td><?= preg_replace('/^[A-Za-z]+-/', '', $req['id']); ?></td>
            <td><?= htmlspecialchars(date('d/m/Y H:i', strtotime($req['data_requisicao']))) ?></td>
            
            <td><?= htmlspecialchars($req['empresa'] == 'BagCleaner' ? 'Bag Cleaner' : $req['empresa']) ?></td>
            
            <td>
                <?php 
                    if ($req['manutencao'] == 1) {
                        echo htmlspecialchars($req['manutencao_nome']);
                    } else {
                        echo htmlspecialchars($req['solicitante']);
                    }
                ?>
            </td>

            <td class="d-flex flex-wrap gap-1">
              <?php if ($req['status'] === 'Rascunho'): ?>
                <a href="adicionar_item.php?id_req=<?= urlencode($req['id']) ?>" class="btn btn-sm btn-primary">
                  ✏️ Editar
                </a>
          <?php elseif ($req['status'] === 'Corrigir'): ?>
    <?php endif; ?>

<?php if ($usuario_id == 35 && $req['status'] !== 'Rascunho'): ?>
    <form action="voltar_rascunho.php" method="POST" onsubmit="return confirm('Tem certeza que deseja voltar esta requisição para Rascunho?');" style="display:inline;">
        <input type="hidden" name="id_req" value="<?= htmlspecialchars($req['id']) ?>">
        <button type="submit" class="btn btn-sm btn-secondary" title="Voltar para Rascunho">
            <i class="bi bi-arrow-counterclockwise"></i> Rascunho
        </button>
    </form>
<?php endif; ?>

              <?php if (in_array($req['status'], array('Pendente', 'Comprado'))): ?>
                <form action="confirmar_chegada.php" method="POST" onsubmit="return confirm('Deseja realmente confirmar a chegada?');">
                  <input type="hidden" name="id_req" value="<?= htmlspecialchars($req['id']) ?>">
                  <button type="submit" class="btn btn-sm btn-success">✅ Chegou</button>
                </form>
              <?php endif; ?>

              <a href="gerar_pdf.php?id_req=<?= urlencode($req['id']) ?>" class="btn btn-sm btn-danger" target="_blank">
                📄 PDF
              </a>

               <button type="button" class="btn btn-sm btn-info btn-historico" 
                      data-bs-toggle="modal" 
                      data-bs-target="#modalHistorico" 
                      data-idreq="<?= htmlspecialchars($req['id']) ?>">
                                <i class="bi bi-clock-history"></i> Histórico
              </button>

              
            </td>
          </tr>
        <?php endforeach; ?>
      </tbody>
    </table>
  <?php endif; ?>
</div>

<?php if (isset($_GET['msg']) && $_GET['msg'] === 'confirmado'): ?>
  <div class="alert alert-success text-dark">✅ Chegada confirmada com sucesso!</div>
<?php endif; ?>

<nav aria-label="Navegação de páginas">
  <ul class="pagination justify-content-center mt-4">
    <?php 
        // Monta a string de filtros para manter na URL
        $queryString = "&id_busca=" . urlencode($idBusca) . "&item_busca=" . urlencode($itemBusca);
        if ($podeFiltrarEmpresa && !empty($filtroEmpresa)) {
            $queryString .= "&filtro_empresa=" . urlencode($filtroEmpresa);
        }

        // --- Lógica para limitar a 5 botões de paginação ---
        $max_links = 5;
        $inicio_pag = max(1, $pagina - 2);
        $fim_pag = min($total_paginas, $pagina + 2);

        if ($inicio_pag == 1) {
            $fim_pag = min($total_paginas, $inicio_pag + $max_links - 1);
        }
        if ($fim_pag == $total_paginas) {
            $inicio_pag = max(1, $fim_pag - $max_links + 1);
        }
        $inicio_pag = max(1, $inicio_pag); // Garante que não seja < 1
    ?>

    <?php if ($pagina > 1): ?>
      <li class="page-item">
        <a class="page-link" href="?pagina=<?= $pagina - 1 ?><?= $queryString ?>">« Anterior</a>
      </li>
    <?php endif; ?>

    <?php for ($i = $inicio_pag; $i <= $fim_pag; $i++): ?>
      <li class="page-item <?= $i == $pagina ? 'active' : '' ?>">
        <a class="page-link" href="?pagina=<?= $i ?><?= $queryString ?>"><?= $i ?></a>
      </li>
    <?php endfor; ?>

    <?php if ($pagina < $total_paginas): ?>
      <li class="page-item">
        <a class="page-link" href="?pagina=<?= $pagina + 1 ?><?= $queryString ?>">Próxima »</a>
      </li>
    <?php endif; ?>
  </ul>
</nav>

<div class="modal fade" id="modalHistorico" tabindex="-1" aria-labelledby="modalHistoricoLabel" aria-hidden="true">
  <div class="modal-dialog modal-lg modal-dialog-centered modal-dialog-scrollable">
    <div class="modal-content">
      <div class="modal-header">
        <h5 class="modal-title text-dark" id="modalHistoricoLabel">Histórico da Requisição</h5>
        <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
      </div>
      <div class="modal-body" id="historico-conteudo">
        <p class="text-dark">Carregando...</p>
      </div>
      <div class="modal-footer d-flex justify-content-between">
        <a href="#" id="btnVerItensHistorico" class="btn btn-primary">Ver Itens</a>
        <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Fechar</button>
      </div>
    </div>
  </div>
</div>

<script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/js/bootstrap.bundle.min.js"></script>

<script>
document.addEventListener('DOMContentLoaded', function () {
    var modalHistorico = document.getElementById('modalHistorico');
    var modalBodyHistorico = document.getElementById('historico-conteudo');
    var modalTitleHistorico = document.getElementById('modalHistoricoLabel');
    var btnVerItens = document.getElementById('btnVerItensHistorico'); 

    modalHistorico.addEventListener('show.bs.modal', function (event) {
        var button = event.relatedTarget;
        var idReq = button.getAttribute('data-idreq');

        // Atualiza o href do botão
        btnVerItens.href = 'detalhes_requisicao.php?id_req=' + encodeURIComponent(idReq);

        modalTitleHistorico.textContent = 'Histórico da Requisição: ' + idReq;
        modalBodyHistorico.innerHTML = '<p class="text-dark">Carregando...</p>';

        fetch('buscar_historico.php?id_req=' + encodeURIComponent(idReq))
            .then(function(response) {
                if (!response.ok) { throw new Error('Erro na rede: ' + response.statusText); }
                return response.json();
            })
            .then(function(data) {
                var html = '';
                if (data.success && data.historico.length > 0) {
                    html = '<ul class="list-group">';
                    data.historico.forEach(function(item) {
                        html += '<li class="list-group-item text-dark" style="border: 1px solid #dee2e6; margin-bottom: 5px; border-radius: 5px;">';
                        html += '<small class="text-muted">' + item.data_registro_formatada + '</small><br>';
                        html += '<strong>Usuário:</strong> ' + item.nome_usuario;
                        if (item.ocorrencia) { html += '<br><strong>Ocorrência:</strong> ' + item.ocorrencia; }
                        
                        // Lógica de exibição de previsão
                        if (item.data_previsao_nova_formatada) {
                            if (!item.data_previsao_antiga_formatada || item.data_previsao_antiga_formatada === 'N/A') {
                                html += '<br><strong>Previsão adicionada:</strong> ' + item.data_previsao_nova_formatada;
                            } else {
                                html += '<br><strong>Previsão alterada:</strong> de ' + item.data_previsao_antiga_formatada + ' para ' + item.data_previsao_nova_formatada;
                            }
                        }
                        html += '</li>';
                    });
                    html += '</ul>';
                } else if (data.success) {
                    html = '<p class="text-dark">Nenhum histórico encontrado.</p>';
                } else {
                    html = '<p class="text-danger">Erro: ' + data.message + '</p>';
                }
                modalBodyHistorico.innerHTML = html;
            })
            .catch(function(error) {
                modalBodyHistorico.innerHTML = '<p class="text-danger">Falha ao carregar: ' + error.message + '</p>';
            });
    });
});
</script>
</body>
</html>