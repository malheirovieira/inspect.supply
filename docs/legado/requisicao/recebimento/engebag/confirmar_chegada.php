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

// --- Coleta de Dados ---
$id_usuario_logado = $_SESSION['usuario_id'];
$id_requisicao = $_POST['id_requisicao'];
$data_chegada = !empty($_POST['data_chegada']) ? $_POST['data_chegada'] : null;

// URL de origem (página de compradas)
$redirect_url_origem = "requisicoes_compradas.php";
// URL de destino (página de concluídas - ou a mesma se preferir)
$redirect_url_sucesso = "minhas_concluidas.php"; 


// --- Validação ---
if (empty($id_requisicao) || empty($data_chegada)) {
    header("Location: " . $redirect_url_origem . "?erro=" . urlencode("A Data de Chegada é obrigatória."));
    exit();
}

// --- Lógica de Banco de Dados ---
try {
    $pdo_mysql->beginTransaction();

    // 1. Atualizar a requisição (Muda status para 'Concluido' e grava data_chegada)
    // Verifica se o status ATUAL é 'Comprado'
    $sql_update = "UPDATE requisicao 
                   SET status = 'Concluido', 
                       data_chegada = :data_chegada, 
                       id_usuario_alteracao = :id_user 
                   WHERE id = :id_req AND status IN ('Comprado', 'Parcial')"; // <-- Só confirma se estiver 'Comprado'
    
    $stmt_update = $pdo_mysql->prepare($sql_update);
    $stmt_update->execute(array(
        ':data_chegada' => $data_chegada,
        ':id_user' => $id_usuario_logado,
        ':id_req' => $id_requisicao
    ));

    // Verifica se alguma linha foi afetada
    if ($stmt_update->rowCount() == 0) {
         throw new Exception("Requisição não encontrada ou já não estava com status 'Comprado'.");
    }

    // 2. Inserir no histórico (opcional, mas bom registrar a ação)
    $ocorrencia_log = "Chegada confirmada em " . date("d/m/Y", strtotime($data_chegada)) . ". Status alterado para 'Concluído'.";
    $sql_log = "INSERT INTO requisicao_historico (id_requisicao, id_usuario, ocorrencia) 
                VALUES (:id_req, :id_user, :ocorrencia)";
    
    $stmt_log = $pdo_mysql->prepare($sql_log);
    $stmt_log->execute(array(
        ':id_req' => $id_requisicao,
        ':id_user' => $id_usuario_logado,
        ':ocorrencia' => $ocorrencia_log 
    ));
    
    // 3. Confirma
    $pdo_mysql->commit();
    
    // 4. Redireciona para a página de CONCLUÍDAS
    header("Location: " . $redirect_url_sucesso . "?sucesso=" . urlencode("Chegada da Requisição " . $id_requisicao . " confirmada."));
    exit();

} catch (Exception $e) {
    // 5. Desfaz em caso de erro
    $pdo_mysql->rollBack();
    // Volta para a página de COMPRADAS com o erro
    header("Location: " . $redirect_url_origem . "?erro=" . urlencode("Erro: " . $e->getMessage()));
    exit();
}
?>