<?php
session_start();
include 'config.php';

// Verifica login
if (!isset($_SESSION['usuario_id'])) {
    header("Location: login_email.php");
    exit;
}

$usuario_id   = $_SESSION['usuario_id'];
$nome_usuario = isset($_SESSION['nome']) ? $_SESSION['nome'] : '';

if ($_SERVER['REQUEST_METHOD'] == 'POST' && isset($_POST['id_req'])) {
    
    $id_requisicao = $_POST['id_req'];

    try {
        // 1. Verificação de Segurança CORRIGIDA
        // Permite excluir se o ID bater, status for Rascunho E (for o usuário dono do ID OU for o solicitante pelo nome)
        $sql_check = "SELECT id FROM requisicao 
                      WHERE id = :id 
                      AND status = 'Rascunho'
                      AND (id_usuario = :id_usuario OR solicitante = :solicitante)";
        
        $stmt = $pdo_mysql->prepare($sql_check);
        $stmt->execute(array(
            ':id' => $id_requisicao,
            ':id_usuario' => $usuario_id,
            ':solicitante' => $nome_usuario
        ));

        if ($stmt->rowCount() > 0) {
            
            // 2. Excluir os ITENS primeiro (para evitar erro de chave estrangeira se não tiver cascade)
            $sql_delete_itens = "DELETE FROM requisicao_itens WHERE id_requisicao = :id";
            $stmt_itens = $pdo_mysql->prepare($sql_delete_itens);
            $stmt_itens->execute(array(':id' => $id_requisicao));

            // 3. Excluir a REQUISIÇÃO (Cabeçalho)
            $sql_delete_req = "DELETE FROM requisicao WHERE id = :id";
            $stmt_req = $pdo_mysql->prepare($sql_delete_req);
            $stmt_req->execute(array(':id' => $id_requisicao));

            // Redireciona com sucesso (Assumindo que o arquivo de listagem se chama visualizar_rascunho.php)
            header("Location: visualizar_rascunho.php?msg=excluido"); 
            exit;

        } else {
            // Se não encontrou, ou não é rascunho, ou não pertence ao usuário
            header("Location: visualizar_rascunho.php?erro=Permissao negada ou requisicao nao encontrada.");
            exit;
        }

    } catch (PDOException $e) {
        header("Location: visualizar_rascunho.php?erro=Erro no banco de dados: " . urlencode($e->getMessage()));
        exit;
    }
} else {
    header("Location: visualizar_rascunho.php");
    exit;
}
?>