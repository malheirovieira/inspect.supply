<?php
session_start();
include 'config.php'; // conexão com $pdo_mysql

if (!isset($_SESSION['usuario_id'])) {
    header("Location: login_email.php");
    exit;
}

if ($_SERVER['REQUEST_METHOD'] === 'POST' && isset($_POST['id_req'])) {
    $id_req = $_POST['id_req'];

    try {
        $stmt = $pdo_mysql->prepare("UPDATE requisicao SET status = 'Chegou' WHERE id = :id");
        $stmt->execute(['id' => $id_req]);
        header("Location: minhas_requisicoes.php?msg=confirmado");
        exit;
    } catch (PDOException $e) {
        die("Erro ao confirmar: " . $e->getMessage());
    }
} else {
    die("Requisição inválida.");
}
