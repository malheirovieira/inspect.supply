<?php
session_start();
// Caminho do Include (PHP 5.6)
include dirname(dirname(__FILE__)) . '/../config.php'; 

// --- Validação de Segurança ---
if (!isset($_SESSION['usuario_id'])) {
    header("Location: minhas_concluidas.php?erro=" . urlencode("Usuário não autenticado."));
    exit();
}
if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    header("Location: minhas_concluidas.php");
    exit();
}

// --- Coleta de Dados ---
$id_usuario_logado = $_SESSION['usuario_id'];
$id_requisicao = $_POST['id_requisicao'];
// 1. Pega o motivo do usuário
$ocorrencia_motivo = !empty($_POST['ocorrencia']) ? trim($_POST['ocorrencia']) : null;

// URL de origem (página de concluídas)
$redirect_url_origem = "minhas_concluidas.php"; 
// URL de destino (página de compradas)
$redirect_url_sucesso = "minhas_concluidas.php"; 


// --- Validação ---
// 2. Valida o motivo
if (empty($id_requisicao) || empty($ocorrencia_motivo)) {
    header("Location: " . $redirect_url_origem . "?erro=" . urlencode("O Motivo (Ocorrência) é obrigatório para retornar o status."));
    exit();
}

// --- Lógica de Banco de Dados ---
try {
    $pdo_mysql->beginTransaction();

    // 3. Atualizar a requisição (Muda status para 'Comprado' e LIMPA a data_chegada)
    $sql_update = "UPDATE requisicao 
                   SET status = 'Comprado', 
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

    // --- NOVO: ZERAR ITENS RECEBIDOS ---
    // Como a requisição voltou para 'Comprado', assumimos que nada foi recebido ainda.
    $sql_zera_itens = "UPDATE requisicao_itens 
                       SET quantidade_recebida = 0,
                       data_item = 0
                       WHERE id_requisicao = :id_req";
    
    $stmt_zera = $pdo_mysql->prepare($sql_zera_itens);
    $stmt_zera->execute(array(
        ':id_req' => $id_requisicao
    ));
    // --- FIM DA ALTERAÇÃO ---
    
    // --- CORREÇÃO: Formata a ocorrência para o log ---
    $ocorrencia_log = "Status de 'Concluído' para 'Comprado'. Motivo: " . $ocorrencia_motivo;
    // --- FIM DA CORREÇÃO ---

    // 4. Inserir no histórico
    $sql_log = "INSERT INTO requisicao_historico (id_requisicao, id_usuario, ocorrencia) 
                VALUES (:id_req, :id_user, :ocorrencia)";
    
    $stmt_log = $pdo_mysql->prepare($sql_log);
    $stmt_log->execute(array(
        ':id_req' => $id_requisicao,
        ':id_user' => $id_usuario_logado,
        ':ocorrencia' => $ocorrencia_log // 4. Grava o log formatado
    ));
    
    // 5. Confirma
    $pdo_mysql->commit();
    
    // 6. Redireciona para a página de COMPRADAS com sucesso
    header("Location: " . $redirect_url_sucesso . "?sucesso=" . urlencode("Requisição " . $id_requisicao . " retornou para 'Comprado' e itens foram zerados."));
    exit();

} catch (Exception $e) {
    // 7. Desfaz em caso de erro
    $pdo_mysql->rollBack();
    // Volta para a página de CONCLUÍDAS com o erro
    header("Location: " . $redirect_url_origem . "?erro=" . urlencode("Erro: " . $e->getMessage()));
    exit();
}
?>