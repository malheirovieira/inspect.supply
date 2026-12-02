<?php
session_start();
include dirname(dirname(__FILE__)) . '/../config.php'; 

if (!isset($_SESSION['usuario_id']) || $_SERVER['REQUEST_METHOD'] != 'POST') {
    header("Location: requisicoes_compradas.php?erro=Acesso Invalido");
    exit;
}

$id_requisicao = $_POST['id_requisicao'];
$itens_recebidos = isset($_POST['itens']) ? $_POST['itens'] : array();
$datas_recebidas = isset($_POST['datas']) ? $_POST['datas'] : array(); // Novo array de datas
$data_hoje = date('Y-m-d');
$usuario_id = $_SESSION['usuario_id'];

try {
    $pdo_mysql->beginTransaction();

    // 1. Atualiza a quantidade recebida de cada item E a data_item se estiver concluído
    // Usamos :dt_escolhida em vez de fixar a data de hoje
    $sqlItem = "UPDATE requisicao_itens 
                SET quantidade_recebida = :qtd,
                    data_item = CASE 
                        WHEN :qtd_check >= quantidade THEN :dt_escolhida 
                        ELSE data_item 
                    END
                WHERE id = :id_item";
    
    $stmtItem = $pdo_mysql->prepare($sqlItem);

    foreach ($itens_recebidos as $id_item => $qtd) {
        
        // Determina qual data usar: a enviada pelo usuário ou hoje como fallback
        $data_para_gravar = !empty($datas_recebidas[$id_item]) ? $datas_recebidas[$id_item] : $data_hoje;

        // Precisamos passar o valor da quantidade duas vezes com chaves diferentes
        $stmtItem->execute(array(
            ':qtd' => $qtd,       // Para o UPDATE
            ':qtd_check' => $qtd, // Para a verificação do CASE
            ':dt_escolhida' => $data_para_gravar, // Data selecionada no modal
            ':id_item' => $id_item
        ));
    }

    // 2. Verifica o status global da requisição
    $sqlCheck = "SELECT 
                    SUM(quantidade) as total_pedido,
                    SUM(quantidade_recebida) as total_recebido
                 FROM requisicao_itens 
                 WHERE id_requisicao = :id_req";
    $stmtCheck = $pdo_mysql->prepare($sqlCheck);
    $stmtCheck->execute(array(':id_req' => $id_requisicao));
    $dados = $stmtCheck->fetch(PDO::FETCH_ASSOC);

    $total_pedido = floatval($dados['total_pedido']);
    $total_recebido = floatval($dados['total_recebido']);

    $novo_status = 'Parcial'; // Default
    $data_chegada_final = null;
    $texto_historico_base = "Recebimento parcial registrado.";

    // Margem de erro pequena para float ou se recebeu tudo/mais
    if ($total_recebido >= $total_pedido && $total_pedido > 0) {
        $novo_status = 'Concluido';
        $data_chegada_final = $data_hoje;
        $texto_historico_base = "Recebimento total registrado.";
    }

    // 3. Atualiza a tabela requisicao
    $sqlUpdateReq = "UPDATE requisicao 
                     SET status = :status, 
                         data_chegada = :dt_chegada,
                         id_usuario_alteracao = :user
                     WHERE id = :id_req";
    $stmtReq = $pdo_mysql->prepare($sqlUpdateReq);
    $stmtReq->execute(array(
        ':status' => $novo_status,
        ':dt_chegada' => $data_chegada_final, 
        ':user' => $usuario_id,
        ':id_req' => $id_requisicao
    ));

    // 4. Registra no histórico
    $ocorrencia = $texto_historico_base;
    
    $sqlHist = "INSERT INTO requisicao_historico (id_requisicao, id_usuario, ocorrencia) VALUES (:id_req, :user, :ocorr)";
    $stmtHist = $pdo_mysql->prepare($sqlHist);
    $stmtHist->execute(array(
        ':id_req' => $id_requisicao,
        ':user' => $usuario_id,
        ':ocorr' => $ocorrencia
    ));

    $pdo_mysql->commit();
    header("Location: requisicoes_compradas.php?sucesso=Recebimento registrado com sucesso! Status: $novo_status");

} catch (Exception $e) {
    $pdo_mysql->rollBack();
    header("Location: requisicoes_compradas.php?erro=Erro ao processar: " . $e->getMessage());
}
?>