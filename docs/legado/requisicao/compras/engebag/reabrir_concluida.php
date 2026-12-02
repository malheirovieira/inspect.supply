<?php
session_start();
// Caminho do Include (PHP 5.6)
include dirname(dirname(__FILE__)) . '/../config.php'; 

// --- Validação de Segurança ---
if (!isset($_SESSION['usuario_id'])) {
    header("Location: requisicoes_concluidas.php?erro=" . urlencode("Usuário não autenticado."));
    exit();
}
if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    header("Location: requisicoes_concluidas.php");
    exit();
}

// --- Coleta de Dados ---
$id_usuario_logado = $_SESSION['usuario_id'];
$id_requisicao = $_POST['id_requisicao'];
$motivo_reabrir = !empty($_POST['motivo_reabrir']) ? trim($_POST['motivo_reabrir']) : null;

// URL de origem (página de concluídas)
$redirect_url_origem = "requisicoes_concluidas.php";
// URL de destino (página de abertas)
$redirect_url_sucesso = "requisicoes_concluidas.php";


// --- Validação ---
if (empty($id_requisicao) || empty($motivo_reabrir)) {
    header("Location: " . $redirect_url_origem . "?erro=" . urlencode("O Motivo é obrigatório para reabrir."));
    exit();
}

// --- Lógica de Banco de Dados ---
try {
    $pdo_mysql->beginTransaction();

    // 1. Atualizar a requisição (Volta para 'Aberto' e limpa data_chegada)
    $sql_update = "UPDATE requisicao 
                   SET status = 'Aberto', 
                       data_chegada = NULL, 
                       id_usuario_alteracao = :id_user 
                   WHERE id = :id_req AND status = 'Concluido'"; 
    
    $stmt_update = $pdo_mysql->prepare($sql_update);
    $stmt_update->execute(array(
        ':id_user' => $id_usuario_logado,
        ':id_req' => $id_requisicao
    ));

    if ($stmt_update->rowCount() == 0) {
         throw new Exception("Requisição não encontrada ou já não estava com status 'Concluído'.");
    }

    // --- CORREÇÃO: Formata a ocorrência para o log ---
    $ocorrencia_log = "Status retornado de 'Concluído' para 'Aberto'. Motivo: " . $motivo_reabrir;
    // --- FIM DA CORREÇÃO ---

    // 2. Inserir no histórico
    $sql_log = "INSERT INTO requisicao_historico (id_requisicao, id_usuario, ocorrencia) 
                VALUES (:id_req, :id_user, :ocorrencia)";
    
    $stmt_log = $pdo_mysql->prepare($sql_log);
    $stmt_log->execute(array(
        ':id_req' => $id_requisicao,
        ':id_user' => $id_usuario_logado,
        ':ocorrencia' => $ocorrencia_log // Grava o log formatado
    ));
    
    // 3. Confirma
    $pdo_mysql->commit();
    
    // 4. Redireciona para a página de ABERTAS
    header("Location: " . $redirect_url_sucesso . "?sucesso=" . urlencode("Requisição " . $id_requisicao . " foi reaberta."));
    exit();

} catch (Exception $e) {
    // 5. Desfaz em caso de erro
    $pdo_mysql->rollBack();
    header("Location: " . $redirect_url_origem . "?erro=" . urlencode("Erro: " . $e->getMessage()));
    exit();
}
?>