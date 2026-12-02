<?php
session_start();
if (!isset($_SESSION['logado']) || $_SESSION['logado'] !== true) {
    header("Location: ../senha.php");
    exit();
}
?>

<?php
// --- CONFIGURAÇÃO DO BANCO DE DADOS ---
require_once '/../../config.php'; // <-- usa a conexão central

// Coleta filtros
$statusSelecionado = isset($_GET['status']) ? $_GET['status'] : '';
$empresaSelecionada = isset($_GET['empresa']) ? $_GET['empresa'] : '';
$buscaNome = isset($_GET['nome']) ? $_GET['nome'] : '';
$buscaId = isset($_GET['id']) ? $_GET['id'] : '';
$dataInicio = isset($_GET['data_inicio']) ? $_GET['data_inicio'] : '';
$dataFim = isset($_GET['data_fim']) ? $_GET['data_fim'] : '';
$manutencaoSelecionada = isset($_GET['manutencao']) ? $_GET['manutencao'] : '';
$pagina = isset($_GET['pagina']) ? max((int)$_GET['pagina'], 1) : 1;
$limite = 10;
$offset = ($pagina - 1) * $limite;


$sql = "
    SELECT
        r.id,
        r.data_requisicao,
        r.departamento,
        r.empresa,
        r.solicitante,
        r.status,
        r.manutencao,
        r.manutencao_nome, 
        GROUP_CONCAT(DISTINCT ri.descricao_uso SEPARATOR ' | ') AS descricoes_uso
    FROM
        requisicao AS r
    LEFT JOIN
        requisicao_itens AS ri ON r.id = ri.id_requisicao
        WHERE r.manutencao = 1  AND r.empresa = 'BagCleaner'  -- 🔒 FILTRO FIXO
        ";

if ($statusSelecionado) {
    $sql .= " AND r.status = '" . $conn->real_escape_string($statusSelecionado) . "'";
}
if ($empresaSelecionada) {
    $sql .= " AND r.empresa = '" . $conn->real_escape_string($empresaSelecionada) . "'";
}
if ($buscaNome) {
    $sql .= " AND r.manutencao_nome LIKE '%" . $conn->real_escape_string($buscaNome) . "%'";
}
if ($buscaId) {
    $sql .= " AND r.id LIKE '%" . $conn->real_escape_string($buscaId) . "%'";
}
if ($dataInicio && $dataFim) {
    $sql .= " AND r.data_requisicao BETWEEN '" . $conn->real_escape_string($dataInicio) . " 00:00:00' AND '" . $conn->real_escape_string($dataFim) . " 23:59:59'";
}

if ($manutencaoSelecionada !== '') {
    $sql .= " AND r.manutencao = " . ($manutencaoSelecionada == '1' ? '1' : '0');
}

// --- ALTERAÇÃO AQUI: Ordenação por data_requisicao ---
$sql .= " GROUP BY r.id ORDER BY r.data_requisicao DESC, r.id DESC LIMIT $limite OFFSET $offset";

$resultado = $conn->query($sql);
$requisicoes = $resultado->fetch_all(MYSQLI_ASSOC);
?>

<!DOCTYPE html>
<html lang="pt-BR">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Requisições</title>
    <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css" rel="stylesheet">
    <link href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.3/font/bootstrap-icons.css" rel="stylesheet">
    <style>
        body {
      background: linear-gradient(135deg, #003680, #09194eff);
      min-height: 100vh;
      color: white;
    }
      #a {
    background-color: white;
    color: black;
    width: 100%;
    border-radius: 10px;
    padding: 30px;
    margin-top: 30px;
}
        .form-label {
            font-weight: bold;
        }
        .btn-pdf {
            background-color: #dc3545;
            color: white;
        }
        .btn-pdf:hover {
            background-color: #b02a37;
        }
        .tr-manutencao {
    background-color: #e0f0ff !important; /* Azul claro */
}

    </style>
</head>
<body>
<nav class="navbar navbar-expand-lg navbar-dark bg-dark shadow">
    <div class="container-fluid">
        <a class="navbar-brand" href="home.php"> Compras</a>
    </div>
</nav>
<div id="a" class="container-fluid">
    <h3 class="mb-4">Lista de Manutenção - Bag Cleaner</h3>
    <form method="GET" class="row g-3 mb-4">
        <div class="col-md-2">
            <label class="form-label">Status</label>
            <select name="status" class="form-select">
                <option value="">Todos</option>
                <?php
                foreach (["Aberto",  "Cancelado", "Comprado", "Chegou", "Visualizado", "Corrigir"] as $status) {
                    $sel = $status == $statusSelecionado ? 'selected' : '';
                    echo "<option value='$status' $sel>$status</option>";
                }
                ?>
            </select>
        </div>
      
        <div class="col-md-2">
            <label class="form-label">Nome</label>
            <input type="text" name="nome" value="<?= htmlspecialchars($buscaNome) ?>" class="form-control">
        </div>
        <div class="col-md-2">
            <label class="form-label">ID</label>
            <input type="text" name="id" value="<?= htmlspecialchars($buscaId) ?>" class="form-control">
        </div>
        <div class="col-md-2">
            <label class="form-label">De</label>
            <input type="date" name="data_inicio" value="<?= htmlspecialchars($dataInicio) ?>" class="form-control">
        </div>
        <div class="col-md-2">
            <label class="form-label">Até</label>
            <input type="date" name="data_fim" value="<?= htmlspecialchars($dataFim) ?>" class="form-control">
        </div>
        <div class="col-md-2">
</div>

        <div class="col-12 text-end">
        <a href="home.php" class="btn btn-secondary ">Voltar</a>
    
        <button type="submit" class="btn btn-primary">Filtrar</button>
        </div>
    </form>

    <div class="table-responsive">
        <table class="table table-bordered table-hover align-middle">
            <thead class="table-dark">
                <tr>
                    <th>ID</th>
                    <th>Data</th>
                    <th>Solicitante</th>
                    <th>Departamento</th>
                    <th>Descrição de uso</th>
                    <th>Status</th>
                   
                    <th>Ações</th>
                </tr>
            </thead>
            <tbody>
                <?php if (empty($requisicoes)): ?>
                    <tr><td colspan="8" class="text-center">Nenhuma requisição encontrada.</td></tr>
                <?php else: ?>
                    <?php foreach ($requisicoes as $req): ?>
    <tr class="<?= $req['manutencao'] == 1 ? 'tr-manutencao' : '' ?>">
<td><?= preg_replace('/^[A-Za-z]+-/', '', $req['id']); ?></td>
        <td><?= date("d/m/Y H:i", strtotime($req['data_requisicao'])) ?></td>
        <td><?= htmlspecialchars($req['manutencao_nome']) ?></td>
        <td><?= htmlspecialchars($req['departamento']) ?></td>
    <td><?= htmlspecialchars($req['descricoes_uso']) ?></td>
        <td><?= $req['status'] ?></td>
    
        <td>
            <a href="mudar_status_manutencao.php?id=<?= $req['id'] ?>" class="btn btn-sm btn-warning">Situação</a>
            <a href="../../gerar_pdf.php?id_req=<?= $req['id'] ?>" class="btn btn-sm btn-pdf" target="_blank">PDF</a>
        </td>
    </tr>
<?php endforeach; ?>


                <?php endif; ?>
            </tbody>
        </table>
    </div>
    <?php
// Obter o total de registros (sem LIMIT), com os mesmos filtros aplicados
$count_sql = "
    SELECT COUNT(DISTINCT r.id) as total
    FROM requisicao AS r
    LEFT JOIN requisicao_itens AS ri ON r.id = ri.id_requisicao
    WHERE r.manutencao = 1 AND r.empresa = 'BagCleaner' 
";
// CORREÇÃO: Mudei de 'Engebag' para 'BagCleaner' no count acima para bater com a query principal

if ($statusSelecionado) {
    $count_sql .= " AND r.status = '" . $conn->real_escape_string($statusSelecionado) . "'";
}
if ($empresaSelecionada) {
    $count_sql .= " AND r.empresa = '" . $conn->real_escape_string($empresaSelecionada) . "'";
}
if ($buscaNome) {
    $count_sql .= " AND r.manutencao_nome LIKE '%" . $conn->real_escape_string($buscaNome) . "%'";
}
if ($buscaId) {
    $count_sql .= " AND r.id LIKE '%" . $conn->real_escape_string($buscaId) . "%'";
}
if ($dataInicio && $dataFim) {
    $count_sql .= " AND r.data_requisicao BETWEEN '" . $conn->real_escape_string($dataInicio) . " 00:00:00' AND '" . $conn->real_escape_string($dataFim) . " 23:59:59'";
}
if ($manutencaoSelecionada !== '') {
    $count_sql .= " AND r.manutencao = " . ($manutencaoSelecionada == '1' ? '1' : '0');
}

$result_total = $conn->query($count_sql);
$row_total = $result_total->fetch_assoc();
$total_rows = $row_total['total'];
$total_paginas = ceil($total_rows / $limite);


// Gerar URL base com filtros
$queryString = $_GET;
unset($queryString['pagina']);
$urlBase = '?' . http_build_query($queryString);
?>

<nav>
    <ul class="pagination justify-content-center mt-3">
        <?php if ($pagina > 1): ?>
            <li class="page-item">
                <a class="page-link" href="<?= $urlBase ?>&pagina=<?= $pagina - 1 ?>">Anterior</a>
            </li>
        <?php endif; ?>

        <?php for ($i = 1; $i <= $total_paginas; $i++): ?>
            <li class="page-item <?= $i == $pagina ? 'active' : '' ?>">
                <a class="page-link" href="<?= $urlBase ?>&pagina=<?= $i ?>"><?= $i ?></a>
            </li>
        <?php endfor; ?>

        <?php if ($pagina < $total_paginas): ?>
            <li class="page-item">
                <a class="page-link" href="<?= $urlBase ?>&pagina=<?= $pagina + 1 ?>">Próximo</a>
            </li>
        <?php endif; ?>
    </ul>
</nav>

</div>
<script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/js/bootstrap.bundle.min.js"></script>
</body>
</html>