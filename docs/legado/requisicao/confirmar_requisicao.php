<?php
session_start();
require_once 'config.php';

if (!isset($_SESSION['usuario_id'])) {
    header("Location: /requisicao/login_email.php");
    exit();
}

if (!isset($_GET['id_req'])) {
    die("ID da requisição não informado.");
}

$id_req = trim($_GET['id_req']); // <-- mantém como string (ex: "3343/25")

// 🔹 1. Verifica se há itens cadastrados
$stmt_itens = $pdo_mysql->prepare("SELECT COUNT(*) AS total FROM requisicao_itens WHERE id_requisicao = ?");
$stmt_itens->execute(array($id_req));
$dados = $stmt_itens->fetch(PDO::FETCH_ASSOC);

if ($dados['total'] == 0) {
    // Mantém o alert apenas para o erro
    echo "<script>alert('⚠️ Não é possível confirmar uma requisição sem itens.'); history.back();</script>";
    exit();
}

// 🔹 2. Atualiza o status da requisição para 'Aberto'
$stmt = $pdo_mysql->prepare("UPDATE requisicao SET status = 'Aberto' WHERE id = ?");

if ($stmt->execute(array($id_req))) {
    
    // --- ALTERAÇÃO AQUI ---
    // Redireciona para decisao.php passando o ID codificado na URL
    // O urlencode é importante por causa da barra "/" no ID
    header("Location: decisao.php?id_req=" . urlencode($id_req));
    exit();
    // ----------------------

} else {
    echo "<script>alert('❌ Erro ao confirmar a requisição.'); history.back();</script>";
}
?>