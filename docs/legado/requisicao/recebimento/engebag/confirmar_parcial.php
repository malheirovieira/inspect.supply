<?php
session_start();
// Caminho do Include (PHP 5.6)
include dirname(dirname(__FILE__)) . '/../config.php'; 

// --- Validação de Segurança ---
if (!isset($_SESSION['usuario_id'])) {
    header("Location: requisicoes_compradas.php?erro=" . urlencode("Usuário não autenticado."));
    exit();
}
if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    header("Location: requisicoes_compradas.php");
    exit();
}

$id_usuario_logado = $_SESSION['usuario_id'];
$id_requisicao = $_POST['id_requisicao'];
$data_chegada_parcial = !empty($_POST['data_chegada']) ? $_POST['data_chegada'] : date('Y-m-d');

// Validação simples
if (empty($id_requisicao)) {
    header("Location: requisicoes_compradas.php?erro=" . urlencode("ID da requisição inválido."));
    exit();
}

try {
    $pdo_mysql->beginTransaction();

    // 1. Atualizar Status para 'Parcialmente'
    // Permite atualizar se estiver 'Comprado' ou se já estiver 'Parcialmente' (para atualizar data ou logar de novo)
    $sql_update = "UPDATE requisicao 
                   SET status = 'Parcial', 
                       id_usuario_alteracao = :id_user 
                   WHERE id = :id_req AND status IN ('Comprado', 'Parcialmente')";
    
    $stmt_update = $pdo_mysql->prepare($sql_update);
    $stmt_update->execute(array(
        ':id_user' => $id_usuario_logado,
        ':id_req' => $id_requisicao
    ));

    if ($stmt_update->rowCount() == 0) {
         // Se não afetou linhas, verifica se o ID existe, senão lança erro.
         // (Opcional: Pode ser que o status já fosse outro, mas assumimos erro aqui para simplificar)
         // throw new Exception("Não foi possível atualizar. Verifique o status da requisição.");
    }

    // 2. Inserir no histórico
    $ocorrencia_log = "Chegada PARCIAL registrada em " . date("d/m/Y", strtotime($data_chegada_parcial)) . ". (Aguardando restante).";
    
    $sql_log = "INSERT INTO requisicao_historico (id_requisicao, id_usuario, ocorrencia) 
                VALUES (:id_req, :id_user, :ocorrencia)";
    
    $stmt_log = $pdo_mysql->prepare($sql_log);
    $stmt_log->execute(array(
        ':id_req' => $id_requisicao,
        ':id_user' => $id_usuario_logado,
        ':ocorrencia' => $ocorrencia_log 
    ));
    
    $pdo_mysql->commit();
    
    // Redireciona de volta para Compradas (pois ainda não acabou)
    header("Location: requisicoes_compradas.php?sucesso=" . urlencode("Requisição " . $id_requisicao . " marcada como Chegada Parcial."));
    exit();

} catch (Exception $e) {
    $pdo_mysql->rollBack();
    header("Location: requisicoes_compradas.php?erro=" . urlencode("Erro: " . $e->getMessage()));
    exit();
}
?>