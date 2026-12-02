<?php
session_start();
include 'config.php'; // conexão PDO

if (!isset($_SESSION['usuario_id'])) {
    header("Location: login_email.php");
    exit;
}

if ($_SERVER['REQUEST_METHOD'] === 'POST' && isset($_POST['id_req'])) {
    $id = $_POST['id_req'];

    try {
        $stmt = $pdo_mysql->prepare("UPDATE requisicao SET status = 'Aberto' WHERE id = :id AND status = 'Inválido'");
        $stmt->execute(['id' => $id]);

        header("Location: minhas_requisicoes.php?msg=refeito"); // ajuste o nome do arquivo conforme o seu
        exit;
    } catch (PDOException $e) {
        die("Erro ao atualizar status: " . $e->getMessage());
    }
} else {
    header("Location: minhas_requisicoes.php");
    exit;
}
?>
