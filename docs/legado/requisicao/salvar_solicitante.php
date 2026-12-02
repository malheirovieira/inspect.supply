<?php
session_start();
require_once 'config.php'; // Sua conexão PDO

if (!isset($_SESSION['usuario_id'])) {
    http_response_code(403);
    echo "Não autorizado";
    exit;
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $id_requisicao = isset($_POST['id_requisicao']) ? $_POST['id_requisicao'] : '';
    $novo_solicitante = isset($_POST['solicitante']) ? trim($_POST['solicitante']) : '';

    if (empty($id_requisicao) || empty($novo_solicitante)) {
        http_response_code(400);
        echo "Dados inválidos";
        exit;
    }

    try {
        // Verifica se a requisição está em modo Rascunho antes de permitir alteração
        $stmtCheck = $pdo_mysql->prepare("SELECT status FROM requisicao WHERE id = ?");
        $stmtCheck->execute(array($id_requisicao));
        $status = $stmtCheck->fetchColumn();

        if ($status !== 'Rascunho') {
            http_response_code(403);
            echo "Não é permitido alterar requisições que não são rascunho.";
            exit;
        }

        // Atualiza o solicitante
        $stmt = $pdo_mysql->prepare("UPDATE requisicao SET solicitante = ? WHERE id = ?");
        $stmt->execute(array($novo_solicitante, $id_requisicao));

        echo "Sucesso";

    } catch (PDOException $e) {
        http_response_code(500);
        echo "Erro no banco: " . $e->getMessage();
    }
}
?>