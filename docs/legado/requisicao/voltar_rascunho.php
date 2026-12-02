<?php
// voltar_rascunho.php
session_start();
include 'config.php'; // Sua conexão PDO $pdo_mysql

// Verifica se o usuário está logado e se é o ID 35
if (!isset($_SESSION['usuario_id']) || $_SESSION['usuario_id'] != 35) {
    // Se não for o 35, redireciona de volta sem fazer nada
    header("Location: " . (isset($_SERVER['HTTP_REFERER']) ? $_SERVER['HTTP_REFERER'] : 'index.php'));
    exit;
}

if ($_SERVER['REQUEST_METHOD'] == 'POST' && isset($_POST['id_req'])) {
    $id_req = $_POST['id_req'];
    $usuario_id = $_SESSION['usuario_id'];

    try {
        // 1. Atualiza o status da requisição para 'Rascunho'
        $sql = "UPDATE requisicao SET status = 'Rascunho' WHERE id = :id";
        $stmt = $pdo_mysql->prepare($sql);
        $stmt->execute(array(':id' => $id_req));

        // 2. Registra no histórico (opcional, mas recomendado)
        $sqlHist = "INSERT INTO requisicao_historico (id_requisicao, id_usuario, data_registro, ocorrencia) 
                    VALUES (:id_req, :id_user, NOW(), 'Status alterado manualmente para Rascunho pelo Gestor (ID 35)')";
        $stmtHist = $pdo_mysql->prepare($sqlHist);
        $stmtHist->execute(array(
            ':id_req' => $id_req,
            ':id_user' => $usuario_id
        ));

    } catch (PDOException $e) {
        // Em caso de erro, você pode registrar em log ou exibir
        // die("Erro: " . $e->getMessage());
    }
}

// Redireciona de volta para a página anterior
header("Location: " . (isset($_SERVER['HTTP_REFERER']) ? $_SERVER['HTTP_REFERER'] : 'index.php'));
exit;
?>