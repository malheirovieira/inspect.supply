<?php
session_start();

// --- CORREÇÃO DE CAMINHO ---
// Garante que o caminho funcione subindo dois níveis a partir do arquivo atual
include dirname(dirname(__FILE__)) . '/../config.php'; 

// --- Validação de Segurança ---
if (!isset($_SESSION['usuario_id'])) {
    header("Location: requisicoes_abertas.php?erro=" . urlencode("Usuário não autenticado."));
    exit();
}
if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    header("Location: requisicoes_abertas.php");
    exit();
}

// --- Coleta de Dados ---
$id_usuario_logado = $_SESSION['usuario_id'];
$id_requisicao = isset($_POST['id_requisicao']) ? $_POST['id_requisicao'] : '';
$novo_status = isset($_POST['novo_status']) ? $_POST['novo_status'] : '';
$data_previsao = !empty($_POST['data_previsao']) ? $_POST['data_previsao'] : null;
// Novo campo
$data_aprovacao = !empty($_POST['data_aprovacao']) ? $_POST['data_aprovacao'] : null;
$ocorrencia = !empty($_POST['ocorrencia']) ? trim($_POST['ocorrencia']) : null;


// --- Validação dos Dados ---
if (empty($id_requisicao) || empty($novo_status)) {
    header("Location: requisicoes_abertas.php?erro=" . urlencode("Dados inválidos."));
    exit();
}
if ($novo_status === 'Comprado') {
    if (empty($data_previsao)) {
        header("Location: requisicoes_abertas.php?erro=" . urlencode("A Data de Previsão é obrigatória para 'Comprado'."));
        exit();
    }
    if (empty($data_aprovacao)) {
        header("Location: requisicoes_abertas.php?erro=" . urlencode("A Data de Aprovação é obrigatória para 'Comprado'."));
        exit();
    }
}

// --- NOVA VALIDAÇÃO (PHP 5.6) ---
// Verifica se a data de previsão é anterior a hoje
if ($novo_status === 'Comprado' && !empty($data_previsao)) {
    
    // Pega o timestamp de "hoje" (meia-noite de hoje)
    $timestamp_hoje = strtotime(date('Y-m-d'));
    
    // Pega o timestamp da data de previsão enviada
    $timestamp_previsao = strtotime($data_previsao);

    if ($timestamp_previsao < $timestamp_hoje) {
        header("Location: requisicoes_abertas.php?erro=" . urlencode("A Data de Previsão não pode ser anterior à data de hoje."));
        exit();
    }
}
// --- FIM DA NOVA VALIDAÇÃO ---

if ($novo_status === 'Cancelado' && empty($ocorrencia)) {
    header("Location: requisicoes_abertas.php?erro=" . urlencode("O Motivo (Ocorrência) é obrigatório para 'Cancelado'."));
    exit();
}


// --- Lógica de Banco de Dados (Transação) ---
try {
    $pdo_mysql->beginTransaction();

    // 1. Prepara o UPDATE base na tabela 'requisicao'
    $sql_update = "UPDATE requisicao 
                   SET status = :status, id_usuario_alteracao = :id_user";
                   
    $params_update = array(
        ':status' => $novo_status,
        ':id_user' => $id_usuario_logado,
        ':id_req' => $id_requisicao
    );

    // Variáveis para o log
    $ocorrencia_log = null;
    $data_prev_nova_log = null;

    if ($novo_status === 'Comprado') {
        $sql_update .= ", data_previsao = :data_previsao";
        $params_update[':data_previsao'] = $data_previsao;
        
        $data_prev_nova_log = $data_previsao;
        
        // Formata a data de aprovação para ficar bonita no texto (dd/mm/aaaa)
        $data_aprovacao_fmt = date('d/m/Y', strtotime($data_aprovacao));

        // Registra na ocorrência conforme solicitado
        $ocorrencia_log = "Status alterado para 'Comprado'. Aprovado em: " . $data_aprovacao_fmt;

    } elseif ($novo_status === 'Cancelado') {
        $ocorrencia_log = "Status alterado para 'Cancelado'. Motivo: " . $ocorrencia;    
    
    } elseif ($novo_status === 'Concluido') {
        // Define a data de chegada como AGORA
        $sql_update .= ", data_chegada = NOW()"; 
        $ocorrencia_log = "Status alterado para 'Concluído'.";

    } elseif ($novo_status === 'Rascunho') {
        // Se for voltar para Rascunho, atualiza a data_requisicao para o momento atual (NOW())
        $sql_update .= ", data_requisicao = NOW()";
        
        // Define a mensagem para o histórico
        if (!empty($ocorrencia)) {
            $ocorrencia_log = "Retornado para Rascunho. " . $ocorrencia;
        } else {
            $ocorrencia_log = "Retornado para Rascunho. Data da requisição atualizada.";
        }
    }

    // Adiciona o WHERE. 
    $sql_update .= " WHERE id = :id_req AND status = 'Aberto'"; 

    $stmt_update = $pdo_mysql->prepare($sql_update);
    $stmt_update->execute($params_update);

    // Verifica se alguma linha foi alterada
    if ($stmt_update->rowCount() == 0) {
        // Opcional: Lançar erro se não encontrou a requisição aberta
        // throw new Exception("Requisição não encontrada ou status já foi alterado.");
    }

    // 2. Prepara o INSERT na tabela 'requisicao_historico'
    $sql_log = "INSERT INTO requisicao_historico 
                    (id_requisicao, id_usuario, ocorrencia, data_previsao_nova) 
                VALUES 
                    (:id_req, :id_user, :ocorrencia, :data_previsao)";
    
    $stmt_log = $pdo_mysql->prepare($sql_log);
    $stmt_log->execute(array(
        ':id_req' => $id_requisicao,
        ':id_user' => $id_usuario_logado,
        ':ocorrencia' => $ocorrencia_log,
        ':data_previsao' => $data_prev_nova_log
    ));

    // 3. Confirma a transação
    $pdo_mysql->commit();

    header("Location: requisicoes_abertas.php?sucesso=1");
    exit();

} catch (Exception $e) {
    // 4. Desfaz em caso de erro
    $pdo_mysql->rollBack();
    header("Location: requisicoes_abertas.php?erro=" . urlencode("Erro no banco de dados: " . $e->getMessage()));
    exit();
}
?>