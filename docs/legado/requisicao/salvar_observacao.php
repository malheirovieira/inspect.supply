<?php
session_start();

if (!isset($_SESSION['usuario_id'])) {
    http_response_code(403);
    echo "Acesso não autorizado.";
    exit();
}

if ($_SERVER["REQUEST_METHOD"] !== "POST") {
    http_response_code(405);
    echo "Método não permitido.";
    exit();
}

// Substituindo ?? por verificação com isset (PHP 5.6 compatível)
$id_requisicao = isset($_POST['id_requisicao']) ? $_POST['id_requisicao'] : '';
$observacao = isset($_POST['observacao']) ? $_POST['observacao'] : '';

if (empty($id_requisicao)) {
    http_response_code(400);
    echo "ID da requisição é obrigatório.";
    exit();
}

// 🔹 Inclui a conexão central
require_once __DIR__ . '/config.php';

$stmt = $conn->prepare("UPDATE requisicao SET observacao = ? WHERE id = ?");
$stmt->bind_param("ss", $observacao, $id_requisicao);

if ($stmt->execute()) {
    echo "Observação atualizada com sucesso.";
} else {
    http_response_code(500);
    echo "Erro ao atualizar: " . $stmt->error;
}

$stmt->close();
$conn->close();
?>
