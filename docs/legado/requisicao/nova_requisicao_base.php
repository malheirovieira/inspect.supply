<?php
session_start();
require_once __DIR__ . '/config.php';

if (!isset($_SESSION['usuario_id'])) {
    header("Location: login_email.php");
    exit;
}

if (empty($_POST['id_req'])) {
    die("ID da requisição não fornecido!");
}

$id_req = $_POST['id_req'];
$empresa = isset($_POST['empresa']) ? $_POST['empresa'] : '';

// 🔹 Verifica se a requisição base possui ao menos 1 item
$sql_verifica_itens = "SELECT COUNT(*) AS total_itens FROM requisicao_itens WHERE id_requisicao = ?";
$stmt = $conn->prepare($sql_verifica_itens);
$stmt->bind_param("s", $id_req);
$stmt->execute();
$result = $stmt->get_result();
$row = $result->fetch_assoc();
$stmt->close();

if ($row['total_itens'] == 0) {
    die("<b>Não é possível criar nova requisição:</b> a requisição atual não possui itens cadastrados.");
}

// 🔹 Busca dados básicos da requisição anterior
$sql_req = "SELECT departamento, empresa, solicitante, manutencao_nome 
            FROM requisicao 
            WHERE id = ?";
$stmt = $conn->prepare($sql_req);
$stmt->bind_param("s", $id_req);
$stmt->execute();
$dados = $stmt->get_result()->fetch_assoc();
$stmt->close();

if (!$dados) {
    die("Requisição base não encontrada!");
}

// 🔹 Redireciona para a página de nova requisição
$_SESSION['dados_requisicao_base'] = $dados;

header("Location: nova_requisicao_manutencao.php");
exit();
?>
