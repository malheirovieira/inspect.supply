<?php
require_once '/../../config.php'; // <-- usa a conexão central


$id = isset($_GET['id']) ? $_GET['id'] : '';
if (!$id) {
    header("Location: manutencao.php");
    exit();
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
$novo_status = isset($_POST['status']) ? $_POST['status'] : '';
    $stmt = $conn->prepare("UPDATE requisicao SET status = ? WHERE id = ?");
    $stmt->bind_param("ss", $novo_status, $id);
    $stmt->execute();
    $stmt->close();
    header("Location: manutencao.php");
    exit();
}

// Consulta status atual
$stmt = $conn->prepare("SELECT status FROM requisicao WHERE id = ?");
$stmt->bind_param("s", $id);
$stmt->execute();
$result = $stmt->get_result();
if ($result->num_rows === 0) die("Requisição não encontrada.");
$requisicao = $result->fetch_assoc();
$stmt->close();
$conn->close();
?>

<!DOCTYPE html>
<html lang="pt-BR">
<head>
    <meta charset="UTF-8">
    <title>Alterar Status</title>
    <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css" rel="stylesheet">
    <style>
        body {
            background-color: #f4f6f9;
            padding-top: 50px;
        }
        .container {
            max-width: 500px;
        }
        .card {
            border-radius: 1rem;
            box-shadow: 0 4px 8px rgba(0,0,0,0.1);
        }
        .btn-custom {
            background-color: #0C1949;
            color: white;
        }
        .btn-custom:hover {
            background-color: #071033;
        }
    </style>
</head>
<body>
<div class="container">
    <div class="card p-4">
        <h4 class="text-center mb-4">Alterar Status da Requisição</h4>
        <h6 class="text-center text-muted">ID: <?php echo htmlspecialchars($id); ?></h6>
        <form method="POST">
            <div class="mb-3">
                <label for="status" class="form-label">Novo Status:</label>
                <select class="form-select" name="status" id="status" required>
                    <?php
                    $opcoes = ['Aberto', 'Comprado', 'Concluido', 'Parcial', 'Cancelado'];
                    foreach ($opcoes as $op) {
                        $sel = ($requisicao['status'] === $op) ? 'selected' : '';
                        echo "<option value=\"$op\" $sel>$op</option>";
                    }
                    ?>
                </select>
            </div>
            <button type="submit" class="btn btn-custom w-100">Salvar</button>
        </form>
        <div class="text-center mt-3">
            <a href="manutencao.php" class="btn btn-outline-secondary btn-sm">Voltar</a>
        </div>
    </div>
</div>
</body>
</html>