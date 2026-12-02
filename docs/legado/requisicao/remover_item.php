<?php
session_start();
if (!isset($_SESSION['usuario_id'])) {
    header("Location: /requisicao/login_email.php");
    exit();
}

// 🔹 Inclui a configuração e conexão centralizada
require_once __DIR__ . '/config.php';

if (isset($_GET['id_item_req']) && is_numeric($_GET['id_item_req']) && isset($_GET['id_req'])) {

    $id_item_req = intval($_GET['id_item_req']);
    $id_requisicao = $_GET['id_req']; // Ex: ENGB-2144 (VARCHAR)

    // Verifica se existe a requisição com esse ID
    $stmt = $conn->prepare("SELECT id FROM requisicao WHERE id = ?");
    $stmt->bind_param("s", $id_requisicao);
    $stmt->execute();
    $resultado = $stmt->get_result();
    if ($resultado->num_rows === 0) {
        $stmt->close();
        die("Requisição não encontrada.");
    }
    $stmt->close();

    // Remove o item da requisição
    $stmt_del = $conn->prepare("DELETE FROM requisicao_itens WHERE id = ?");
    $stmt_del->bind_param("i", $id_item_req);
    $stmt_del->execute();
    $stmt_del->close();

    // Redireciona de volta para a tela de itens
    header("Location: adicionar_item.php?id_req=" . urlencode($id_requisicao) . "&remocao=sucesso");
    exit();

} else {
    header("Location: home.php");
    exit();
}
?>
