<?php
session_start();
include 'config.php'; // sua conexão PDO $pdo_mysql

if (!isset($_SESSION['usuario_id'])) {
    header("Location: login_email.php");
    exit;
}

$usuario_id   = $_SESSION['usuario_id'];
$nome_usuario = isset($_SESSION['nome']) ? $_SESSION['nome'] : '';

// --- NOVO: Verificar se o usuário é 'eb' (Engebag + BagCleaner) ---
$permite_filtro_empresa = false;
try {
    $stmt_perm = $pdo_mysql->prepare("SELECT empresa FROM usuarios WHERE id = :id");
    $stmt_perm->execute(array('id' => $usuario_id));
    $user_data = $stmt_perm->fetch(PDO::FETCH_ASSOC);
    
    if ($user_data && $user_data['empresa'] === 'eb') {
        $permite_filtro_empresa = true;
    }
} catch (PDOException $e) {
    // Falha silenciosa ou log de erro
}

// Captura o filtro da URL se permitido
$filtro_empresa = '';
if ($permite_filtro_empresa && isset($_GET['filtro_empresa']) && !empty($_GET['filtro_empresa'])) {
    $filtro_empresa = $_GET['filtro_empresa'];
}
// ------------------------------------------------------------------

$idBusca = '';
if (isset($_GET['id_busca'])) {
    $idBusca = preg_replace('/[^0-9]/', '', $_GET['id_busca']);
}
$itemBusca = '';
if (isset($_GET['item_busca']) && $_GET['item_busca'] !== '') {
    $itemBusca = trim($_GET['item_busca']);
}

// Paginação
$limite = 10;
$pagina = isset($_GET['pagina']) && is_numeric($_GET['pagina']) ? (int)$_GET['pagina'] : 1;
$offset = ($pagina - 1) * $limite;

// Consulta com filtros
try {
    
    $sql_base = "FROM requisicao r
                 LEFT JOIN requisicao_itens i ON r.id = i.id_requisicao
                 WHERE r.status = 'Rascunho'
                   AND (r.id_usuario = :id_usuario OR r.solicitante = :solicitante)";

    $params = array(
        'id_usuario' => $usuario_id,
        'solicitante' => $nome_usuario
    );

    // --- NOVO: Aplica o filtro de empresa no SQL se selecionado ---
    if (!empty($filtro_empresa)) {
        $sql_base .= " AND r.empresa = :empresa_selecionada";
        $params['empresa_selecionada'] = $filtro_empresa;
    }
    // --------------------------------------------------------------

    if (!empty($idBusca)) {
        $sql_base .= " AND r.id LIKE :id";
        $params['id'] = "%".$idBusca."%";
    }

    if (!empty($itemBusca)) {
        $sql_base .= " AND i.nome_produto LIKE :item";
        $params['item'] = "%".$itemBusca."%";
    }

    // 1. Consulta de contagem total
    $sql_conta = "SELECT COUNT(DISTINCT r.id) " . $sql_base;
    $stmt_conta = $pdo_mysql->prepare($sql_conta);
    $stmt_conta->execute($params);
    $total_registros = $stmt_conta->fetchColumn();
    $total_paginas   = ceil($total_registros / $limite);

    // 2. Consulta paginada
    $sql_paginada = "SELECT DISTINCT 
                        r.id, 
                        r.data_requisicao, 
                        r.empresa, 
                        r.status,
                        CASE 
                            WHEN r.manutencao = 1 THEN 'Manutenção'
                            ELSE r.solicitante
                        END AS solicitante_exibicao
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
  <title>Rascunhos</title>
  <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css" rel="stylesheet" />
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
  </style>
</head>
<body>
  <nav class="navbar navbar-expand-lg navbar-dark shadow">
    <div class="container-fluid">
      <a class="navbar-brand" href="#">📦 Rascunhos</a>
    </div>
  </nav>

<div class="container">
  <h2 class="mb-4">Meus Rascunhos - <?= htmlspecialchars($nome_usuario) ?></h2>

  <?php if (isset($_GET['msg']) && $_GET['msg'] === 'excluido'): ?>
    <div class="alert alert-success text-dark">✅ Requisição excluída com sucesso!</div>
  <?php endif; ?>
  <?php if (isset($_GET['erro'])): ?>
    <div class="alert alert-danger text-dark">❌ <?= htmlspecialchars($_GET['erro']) ?></div>
  <?php endif; ?>

  <form method="GET" class="mb-4" >
    <div class="row align-items-end">
        <div class="col-md-2 mt-2">
            <label for="id_busca" class="form-label">ID:</label>
            <input type="text" name="id_busca" id="id_busca" class="form-control" 
                   value="<?php echo isset($_GET['id_busca']) ? htmlspecialchars($_GET['id_busca']) : ''; ?>">
        </div>
        <div class="col-md-3 mt-2">
            <label for="item_busca" class="form-label">Item:</label>
            <input type="text" name="item_busca" id="item_busca" class="form-control" 
                   value="<?php echo isset($_GET['item_busca']) ? htmlspecialchars($_GET['item_busca']) : ''; ?>">
        </div>

        <?php if ($permite_filtro_empresa): ?>
        <div class="col-md-3 mt-2">
            <label for="filtro_empresa" class="form-label">Empresa:</label>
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
      Nenhum rascunho encontrado.
    </div>
  <?php else: ?>
    <table class="table table-striped table-hover align-middle">
      <thead>
        <tr>
          <th>ID</th>
          <th>Data</th>
          <th>Empresa</th>
          <th>Ações</th>
        </tr>
      </thead>
      <tbody>
        <?php foreach ($requisicoes as $req): ?>
          <tr>
            <td><?= preg_replace('/^[A-Za-z]+-/', '', $req['id']); ?></td>
            <td><?= htmlspecialchars(date('d/m/Y H:i', strtotime($req['data_requisicao']))) ?></td>
            <td><?= htmlspecialchars(formatarEmpresa($req['empresa'])) ?></td>
            <td class="d-flex gap-2">
                
                <a href="adicionar_item.php?id_req=<?= urlencode($req['id']) ?>" class="btn btn-sm btn-primary">
                  ✏️ Editar ou Enviar
                </a>

                <form action="excluir_rascunho.php" method="POST" onsubmit="return confirm('ATENÇÃO: Deseja excluir permanentemente este rascunho e todos os seus itens?');">
                    <input type="hidden" name="id_req" value="<?= htmlspecialchars($req['id']) ?>">
                    <button type="submit" class="btn btn-sm btn-danger">🗑️ Excluir</button>
                </form>

                <a href="gerar_pdf.php?id_req=<?= urlencode($req['id']) ?>" class="btn btn-sm btn-secondary" target="_blank">
                  📄 PDF
                </a>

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
      // Constrói a query string base para manter os filtros na paginação
      $query_url = "&id_busca=" . urlencode($idBusca) . "&item_busca=" . urlencode($itemBusca);
      if ($permite_filtro_empresa && !empty($filtro_empresa)) {
          $query_url .= "&filtro_empresa=" . urlencode($filtro_empresa);
      }
    ?>

    <?php if ($pagina > 1): ?>
      <li class="page-item">
        <a class="page-link" href="?pagina=<?= $pagina - 1 ?><?= $query_url ?>">« Anterior</a>
      </li>
    <?php endif; ?>

    <?php for ($i = 1; $i <= $total_paginas; $i++): ?>
      <li class="page-item <?= $i == $pagina ? 'active' : '' ?>">
        <a class="page-link" href="?pagina=<?= $i ?><?= $query_url ?>"><?= $i ?></a>
      </li>
    <?php endfor; ?>

    <?php if ($pagina < $total_paginas): ?>
      <li class="page-item">
        <a class="page-link" href="?pagina=<?= $pagina + 1 ?><?= $query_url ?>">Próxima »</a>
      </li>
    <?php endif; ?>
  </ul>
</nav>

<script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/js/bootstrap.bundle.min.js"></script>
</body>
</html>