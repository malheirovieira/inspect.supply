<?php
session_start();
include 'config.php'; // sua conexão PDO $pdo_mysql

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
    // Erro silencioso
}

// --- Verificar permissão de empresa ('e', 'b', 'eb') ---
$permite_filtro_empresa = false;
$empresaUsuario = ''; 

try {
    $stmtPermissao = $pdo_mysql->prepare("SELECT empresa FROM usuarios WHERE id = :id");
    $stmtPermissao->execute(array('id' => $usuario_id));
    $dadosUsuario = $stmtPermissao->fetch(PDO::FETCH_ASSOC);
    
    if ($dadosUsuario) {
        $empresaUsuario = $dadosUsuario['empresa'];
        if ($empresaUsuario === 'eb') {
            $permite_filtro_empresa = true;
        }
    }
} catch (PDOException $e) { }

// Recebe o filtro da URL
$filtro_empresa = '';
if ($permite_filtro_empresa && isset($_GET['filtro_empresa']) && !empty($_GET['filtro_empresa'])) {
    $filtro_empresa = $_GET['filtro_empresa'];
}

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

// --- NOVA LÓGICA: Permissões Especiais por ID ---
// Define quais departamentos cada ID especial pode ver
$mapa_permissoes_extras = array(
    5  => array('T.I.', 'Financeiro', 'Compras', 'Expedição'), // ID 5
    24 => array('RH', 'TST'), // ID 24
    35 => array('Operacional', 'Manutenção', 'PCP', 'Processo', 'Qualidade', 'Recepção') // ID 35
);

$sql_extra_dept = "";
$params_extras = array();

// Verifica se o usuário atual tem permissões extras
if (array_key_exists($usuario_id, $mapa_permissoes_extras)) {
    $depts_permitidos = $mapa_permissoes_extras[$usuario_id];
    
    // Cria placeholders para o SQL (ex: :dept_ext_0, :dept_ext_1)
    $placeholders = array();
    foreach ($depts_permitidos as $k => $dept) {
        $key = "dept_ext_" . $k;
        $placeholders[] = ":" . $key;
        $params_extras[$key] = $dept;
    }
    
    if (!empty($placeholders)) {
        // Adiciona a cláusula OR para incluir estes departamentos
        $sql_extra_dept = " OR r.departamento IN (" . implode(',', $placeholders) . ") ";
    }
}
// ------------------------------------------------

// Consulta
try {
    $sql_base = "FROM requisicao r
                 LEFT JOIN requisicao_itens i ON r.id = i.id_requisicao
                 WHERE r.status in ('Comprado', 'Parcial')
                 AND (
                    r.solicitante = :solicitante
                    OR
                    r.id_usuario = :usuario_id
                    OR 
                    r.departamento = :meu_departamento
                    $sql_extra_dept
                 )";
    
    $params = array(
        'solicitante'      => $nome_usuario,
        'usuario_id'       => $usuario_id,
        'meu_departamento' => $nome_meu_departamento
    );

    // Mescla os parâmetros extras (se houver)
    if (!empty($params_extras)) {
        $params = array_merge($params, $params_extras);
    }

    if ($empresaUsuario === 'e') {
        $sql_base .= " AND r.empresa = 'Engebag'";
    } elseif ($empresaUsuario === 'b') {
        $sql_base .= " AND r.empresa = 'BagCleaner'";
    } elseif ($empresaUsuario === 'eb') {
        if (!empty($filtro_empresa)) {
            $sql_base .= " AND r.empresa = :empresa_sel";
            $params['empresa_sel'] = $filtro_empresa;
        }
    }

    if (!empty($idBusca)) {
        $sql_base .= " AND r.id LIKE :id"; 
        $params['id'] = "%$idBusca%";
    }
    if (!empty($itemBusca)) {
        $sql_base .= " AND i.nome_produto LIKE :item";
        $params['item'] = "%" . $itemBusca . "%";
    }

    $sql_conta = "SELECT COUNT(DISTINCT r.id) " . $sql_base;
    $stmt_conta = $pdo_mysql->prepare($sql_conta);
    $stmt_conta->execute($params);
    $total_registros = $stmt_conta->fetchColumn();
    $total_paginas = ceil($total_registros / $limite);

    // ALTERAÇÃO 1: Adicionado r.manutencao_nome ao SELECT
    $sql_paginada = "SELECT DISTINCT r.id, r.data_requisicao, r.empresa, r.solicitante, r.manutencao_nome, r.status, r.data_previsao
                       " . $sql_base . "
                       ORDER BY r.data_requisicao DESC
                       LIMIT $limite OFFSET $offset";
    $stmt = $pdo_mysql->prepare($sql_paginada);
    $stmt->execute($params);
    $requisicoes = $stmt->fetchAll(PDO::FETCH_ASSOC);

} catch (PDOException $e) {
    die("Erro ao buscar requisições: " . $e->getMessage());
}

// Função auxiliar simples para exibição
if (!function_exists('formatarNomeEmpresa')) {
    function formatarNomeEmpresa($nome) {
        if ($nome == 'BagCleaner') return 'Bag Cleaner';
        return $nome;
    }
}
?>

<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Requisições Compradas</title>
  <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css" rel="stylesheet" />
  <style>
      body {
      background: linear-gradient(135deg, #003680, #09194eff);
      min-height: 100vh;
      color: white;
    }
    .container { margin-top: 40px; }
    .table {
      background: white;
      color: black;
      border-radius: 10px;
      overflow: hidden;
    }
    .form-select { max-width: 250px; }
    .modal-body .text-dark { color: #212529 !important; }
    .modal-body .text-danger { color: #dc3545 !important; }
     #historico-conteudo { word-wrap: break-word; overflow-wrap: break-word; }
    #historico-conteudo .list-group-item { white-space: normal; }
    .badge-parcial {
        background-color: #ffc107; color: #000; font-size: 0.75em; font-weight: bold;
        padding: 4px 8px; border-radius: 4px; border: 1px solid #d39e00;
        display: inline-block; margin-top: 5px; animation: pulse-yellow 2s infinite;
    }
    @keyframes pulse-yellow {
        0% { box-shadow: 0 0 0 0 rgba(255, 193, 7, 0.7); }
        70% { box-shadow: 0 0 0 6px rgba(255, 193, 7, 0); }
        100% { box-shadow: 0 0 0 0 rgba(255, 193, 7, 0); }
    }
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
  <h2 class="mb-4">Requisições Compradas - <?= htmlspecialchars($nome_meu_departamento) ?></h2>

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

        <?php if ($permite_filtro_empresa): ?>
        <div class="col-md-3 mt-2">
            <label for="filtro_empresa" class="form-label">Filtrar Empresa:</label>
            <select name="filtro_empresa" id="filtro_empresa" class="form-select">
                <option value="">Todas</option>
                <option value="Engebag" <?= ($filtro_empresa == 'Engebag') ? 'selected' : '' ?>>Engebag</option>
                <option value="BagCleaner" <?= ($filtro_empresa == 'BagCleaner') ? 'selected' : '' ?>>Bag Cleaner</option>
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
      Nenhuma requisição 'Comprada' encontrada.
    </div>
  <?php else: ?>
    <table class="table table-striped table-hover">
      <thead>
        <tr>
          <th>Número</th>
          <th>Data</th>
          <th>Empresa</th>
          <th>Solicitante</th>
          <th>Previsão de Chegada</th>
          <th>Ações</th>
        </tr>
      </thead>
      <tbody>
<?php foreach ($requisicoes as $req): ?>
    <?php 
        $isParcial = ($req['status'] == 'Parcial'); 
        // ALTERAÇÃO 2: Lógica para exibir nome_manutencao se existir, senão solicitante
        $nomeExibir = !empty($req['manutencao_nome']) ? $req['manutencao_nome'] : $req['solicitante'];
    ?>
    <tr class="<?= $isParcial ? 'table-warning' : '' ?>">
        <td>
            <strong><?= preg_replace('/^[A-Za-z]+-/', '', $req['id']); ?></strong>
        </td>
        <td><?= htmlspecialchars(date('d/m/Y H:i', strtotime($req['data_requisicao']))) ?></td>
        
        <td><?= htmlspecialchars($req['empresa'] == 'BagCleaner' ? 'Bag Cleaner' : $req['empresa']) ?></td>
        
        <td><?= htmlspecialchars($nomeExibir) ?></td>
        
        <td class="<?= ($isParcial && empty($req['data_previsao'])) ? 'text-danger fw-bold' : '' ?>">
            <?php
                if (!empty($req['data_previsao'])) {
                    echo htmlspecialchars(date('d/m/Y', strtotime($req['data_previsao'])));
                    if ($isParcial) {
                        echo '<small class="text-muted" style="font-size:0.8em;"> (Recebido Parcialmente)</small>';
                    }
                } else {
                    echo 'N/A';
                }
            ?>
        </td>
        <td class="d-flex flex-wrap gap-1">
            <a href="gerar_pdf.php?id_req=<?= urlencode($req['id']) ?>" class="btn btn-sm btn-danger" target="_blank">
                📄 PDF
            </a>
            <button type="button" 
                    class="btn btn-sm btn-info btn-historico" 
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

<nav aria-label="Navegação de páginas">
  <ul class="pagination justify-content-center mt-4">
    <?php 
        // Monta a string de filtros para manter na URL
        $queryString = '';
        if (!empty($idBusca)) $queryString .= "&id_busca=" . urlencode($idBusca);
        if (!empty($itemBusca)) $queryString .= "&item_busca=" . urlencode($itemBusca);
        if ($permite_filtro_empresa && !empty($filtro_empresa)) {
            $queryString .= "&filtro_empresa=" . urlencode($filtro_empresa);
        }

        // --- Lógica para limitar a 5 botões ---
        $max_links = 5;
        // Calcula o início e fim da janela de paginação
        $inicio_pag = max(1, $pagina - 2);
        $fim_pag = min($total_paginas, $pagina + 2);

        // Ajusta se estiver muito no começo (ex: página 1, mostra até 5)
        if ($inicio_pag == 1) {
            $fim_pag = min($total_paginas, $inicio_pag + $max_links - 1);
        }
        // Ajusta se estiver muito no final (ex: última página, mostra os 4 anteriores)
        if ($fim_pag == $total_paginas) {
            $inicio_pag = max(1, $fim_pag - $max_links + 1);
        }
    ?>

    <?php if ($pagina > 1): ?>
      <li class="page-item"><a class="page-link" href="?pagina=<?= $pagina - 1 ?><?= $queryString ?>">« Anterior</a></li>
    <?php endif; ?>

    <?php for ($i = $inicio_pag; $i <= $fim_pag; $i++): ?>
      <li class="page-item <?= $i == $pagina ? 'active' : '' ?>">
        <a class="page-link" href="?pagina=<?= $i ?><?= $queryString ?>"><?= $i ?></a>
      </li>
    <?php endfor; ?>

    <?php if ($pagina < $total_paginas): ?>
      <li class="page-item"><a class="page-link" href="?pagina=<?= $pagina + 1 ?><?= $queryString ?>">Próxima »</a></li>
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
        <a href="#" id="btnVerItens" class="btn btn-primary">Ver Itens</a>
        <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Fechar</button>
      </div>
    </div>
  </div>
</div>

<script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/js/bootstrap.bundle.min.js"></script>

<script>
document.addEventListener('DOMContentLoaded', function () {
    var modalHistorico = document.getElementById('modalHistorico');
    var modalBody = document.getElementById('historico-conteudo');
    var modalTitle = document.getElementById('modalHistoricoLabel');
    var btnVerItens = document.getElementById('btnVerItens'); // Novo Botão

    modalHistorico.addEventListener('show.bs.modal', function (event) {
        var button = event.relatedTarget;
        var idReq = button.getAttribute('data-idreq');

        // Atualiza o link do botão Ver Itens
        btnVerItens.href = 'detalhes_requisicao.php?id_req=' + encodeURIComponent(idReq);

        modalTitle.textContent = 'Histórico da Requisição: ' + idReq;
        modalBody.innerHTML = '<p class="text-dark">Carregando...</p>';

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
                    html = '<p class="text-danger">Erro ao buscar dados: ' + data.message + '</p>';
                }
                modalBody.innerHTML = html;
            })
            .catch(function(error) {
                modalBody.innerHTML = '<p class="text-danger">Falha ao carregar o histórico. ' + error.message + '</p>';
            });
    });
});
</script>

</body>
</html>