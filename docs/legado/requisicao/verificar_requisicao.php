<?php
session_start();

if (!isset($_SESSION['usuario_id'])) {
    header("Location: /requisicao/login_email.php");
    exit();
}

// Inclui o arquivo de configuração
require_once __DIR__ . '/config.php';

$id_requisicao = isset($_GET['id_req']) ? $_GET['id_req'] : '';

$stmt = $conn->prepare("SELECT id FROM requisicao WHERE id = ?");
$stmt->bind_param("s", $id_requisicao);
$stmt->execute();
$res = $stmt->get_result();

if ($res->num_rows > 0) {
    echo "existe";
} else {
    echo "nao_existe";
}

$stmt->close();
$conn->close();
