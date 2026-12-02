<?php
session_start();
// Caminho do Include (PHP 5.6)
include dirname(dirname(__FILE__)) . '/../config.php'; 

// Define que a resposta será um JSON
header('Content-Type: application/json; charset=utf-8');

// Verificação de segurança básica (usuário logado)
if (!isset($_SESSION['usuario_id'])) {
    echo json_encode(array('success' => false, 'message' => 'Não autorizado'));
    exit;
}

// Verifica se o ID foi enviado
if (!isset($_GET['id_req'])) {
    echo json_encode(array('success' => false, 'message' => 'ID da requisição não fornecido'));
    exit;
}

$id_req = $_GET['id_req'];
$historico_formatado = array();

try {
    // Consulta o histórico e junta com a tabela de usuários para pegar o nome
    $sql = "SELECT 
                h.data_registro, 
                h.ocorrencia, 
                h.data_previsao_antiga, 
                h.data_previsao_nova,
                COALESCE(u.nome, 'Usuário Deletado') AS nome_usuario 
            FROM requisicao_historico h
            LEFT JOIN usuarios u ON h.id_usuario = u.id
            WHERE h.id_requisicao = :id_req
            ORDER BY h.data_registro DESC"; // Mais recente primeiro
    
    $stmt = $pdo_mysql->prepare($sql);
    $stmt->execute(array(':id_req' => $id_req));
    $resultados = $stmt->fetchAll(PDO::FETCH_ASSOC);

    // Formata os dados para o JSON (compatível com PHP 5.6)
    foreach ($resultados as $row) {
        
        // Formata a data de registro
        $data_reg_obj = date_create($row['data_registro']);
        $data_registro_formatada = date_format($data_reg_obj, 'd/m/Y \à\s H:i:s');
        
        // Formata data de previsão antiga (se existir)
        $data_prev_ant_formatada = null;
        if (!empty($row['data_previsao_antiga'])) {
            $data_prev_ant_obj = date_create($row['data_previsao_antiga']);
            $data_prev_ant_formatada = date_format($data_prev_ant_obj, 'd/m/Y');
        }

        // Formata data de previsão nova (se existir)
        $data_prev_nova_formatada = null;
        if (!empty($row['data_previsao_nova'])) {
            $data_prev_nova_obj = date_create($row['data_previsao_nova']);
            $data_prev_nova_formatada = date_format($data_prev_nova_obj, 'd/m/Y');
        }

        $historico_formatado[] = array(
            'nome_usuario' => htmlspecialchars($row['nome_usuario']),
            'data_registro_formatada' => $data_registro_formatada,
            'ocorrencia' => $row['ocorrencia'] ? htmlspecialchars($row['ocorrencia']) : null,
            'data_previsao_antiga_formatada' => $data_prev_ant_formatada,
            'data_previsao_nova_formatada' => $data_prev_nova_formatada
        );
    }

    // Retorna o JSON com sucesso
    echo json_encode(array('success' => true, 'historico' => $historico_formatado));

} catch (PDOException $e) {
    // Retorna JSON com erro
    echo json_encode(array('success' => false, 'message' => 'Erro de banco de dados: ' . $e->getMessage()));
}
?>