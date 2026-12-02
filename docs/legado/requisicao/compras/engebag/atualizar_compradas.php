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
$acao = $_POST['acao'];

// URL de redirecionamento em caso de falha ou sucesso
$redirect_url = "requisicoes_compradas.php";

// --- Validação dos Dados ---
if (empty($id_requisicao) || empty($acao)) {
    header("Location: " . $redirect_url . "?erro=" . urlencode("Dados inválidos."));
    exit();
}

try {
    $pdo_mysql->beginTransaction();

    // --- LÓGICA 1: Alterar Data de Previsão ---
    if ($acao === 'alterar_previsao') {
        
        $nova_data = !empty($_POST['data_previsao']) ? $_POST['data_previsao'] : null;
        // Pega o motivo digitado pelo usuário
        $ocorrencia_motivo = !empty($_POST['ocorrencia_data']) ? trim($_POST['ocorrencia_data']) : null;

        if (empty($nova_data) || empty($ocorrencia_motivo)) {
            header("Location: " . $redirect_url . "?erro=" . urlencode("Data e Motivo são obrigatórios para alterar a previsão."));
            exit();
        }

        // 1. Buscar a data de previsão antiga para o log
        $stmt_old = $pdo_mysql->prepare("SELECT data_previsao FROM requisicao WHERE id = :id");
        $stmt_old->execute(array(':id' => $id_requisicao));
        $data_antiga = $stmt_old->fetchColumn();

        // 2. Atualizar a requisição
        $sql_update = "UPDATE requisicao 
                       SET data_previsao = :data_nova, id_usuario_alteracao = :id_user 
                       WHERE id = :id_req AND status in ('Comprado','Parcial')";
        
        $stmt_update = $pdo_mysql->prepare($sql_update);
        $stmt_update->execute(array(
            ':data_nova' => $nova_data,
            ':id_user' => $id_usuario_logado,
            ':id_req' => $id_requisicao
        ));
        
        // --- CORREÇÃO: Formata a ocorrência para o log ---
        // Formata as datas (compatível com PHP 5.6)
        $data_antiga_format = $data_antiga ? date("d/m/Y", strtotime($data_antiga)) : 'N/A';
        $nova_data_format = date("d/m/Y", strtotime($nova_data));
        // Concatena a AÇÃO + MOTIVO
        $ocorrencia_log = $ocorrencia_motivo;
        // --- FIM DA CORREÇÃO ---

        // 3. Inserir no histórico
        $sql_log = "INSERT INTO requisicao_historico 
                        (id_requisicao, id_usuario, ocorrencia, data_previsao_antiga, data_previsao_nova) 
                    VALUES 
                        (:id_req, :id_user, :ocorrencia, :data_antiga, :data_nova)";
        
        $stmt_log = $pdo_mysql->prepare($sql_log);
        $stmt_log->execute(array(
            ':id_req' => $id_requisicao,
            ':id_user' => $id_usuario_logado,
            ':ocorrencia' => $ocorrencia_log, // Salva o log completo
            ':data_antiga' => $data_antiga,
            ':data_nova' => $nova_data
        ));

        $pdo_mysql->commit();
        header("Location: " . $redirect_url . "?sucesso=" . urlencode("Data de previsão alterada."));
        exit();

    // --- LÓGICA 2: Reabrir Requisição ---
    } elseif ($acao === 'reabrir') {

        // Pega o motivo digitado pelo usuário
        $ocorrencia_motivo = !empty($_POST['ocorrencia_reabrir']) ? trim($_POST['ocorrencia_reabrir']) : null;

        if (empty($ocorrencia_motivo)) {
            header("Location: " . $redirect_url . "?erro=" . urlencode("Motivo é obrigatório para reabrir."));
            exit();
        }

        // 1. Atualizar a requisição (Volta para 'Aberto' e limpa a data de previsão)
        $sql_update = "UPDATE requisicao 
                       SET status = 'Aberto', data_previsao = NULL, id_usuario_alteracao = :id_user 
                       WHERE id = :id_req AND status in ('Comprado','Parcial')";
        
        $stmt_update = $pdo_mysql->prepare($sql_update);
        $stmt_update->execute(array(
            ':id_user' => $id_usuario_logado,
            ':id_req' => $id_requisicao
        ));
        
        // --- CORREÇÃO: Formata a ocorrência para o log ---
        $ocorrencia_log = "Status retornado para 'Aberto'. Motivo: " . $ocorrencia_motivo;
        // --- FIM DA CORREÇÃO ---

        // 2. Inserir no histórico
        $sql_log = "INSERT INTO requisicao_historico (id_requisicao, id_usuario, ocorrencia) 
                    VALUES (:id_req, :id_user, :ocorrencia)";
        
        $stmt_log = $pdo_mysql->prepare($sql_log);
        $stmt_log->execute(array(
            ':id_req' => $id_requisicao,
            ':id_user' => $id_usuario_logado,
            ':ocorrencia' => $ocorrencia_log // Salva o log completo
        ));
        
        $pdo_mysql->commit();
        header("Location: " . $redirect_url . "?sucesso=" . urlencode("Requisição reaberta com status 'Aberto'."));
        exit();

    } else {
        // Ação inválida
        header("Location: " . $redirect_url . "?erro=" . urlencode("Ação desconhecida."));
        exit();
    }

} catch (Exception $e) {
    // Desfaz em caso de erro
    $pdo_mysql->rollBack();
    header("Location: " . $redirect_url . "?erro=" . urlencode("Erro no banco de dados: " . $e->getMessage()));
    exit();
}
?>