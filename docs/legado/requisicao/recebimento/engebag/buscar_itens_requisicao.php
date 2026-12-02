<?php
session_start();
include dirname(dirname(__FILE__)) . '/../config.php'; 

header('Content-Type: application/json; charset=utf-8');

if (!isset($_SESSION['usuario_id']) || !isset($_GET['id_req'])) {
    echo json_encode(array('success' => false, 'message' => 'Acesso negado ou ID inválido'));
    exit;
}

$id_req = $_GET['id_req'];

try {
    // Busca os itens, quantidade solicitada e quantidade já recebida
    $sql = "SELECT id, nome_produto, quantidade, unidade_medida, quantidade_recebida, data_item
            FROM requisicao_itens 
            WHERE id_requisicao = :id_req";
    $stmt = $pdo_mysql->prepare($sql);
    $stmt->execute(array(':id_req' => $id_req));
    $itens = $stmt->fetchAll(PDO::FETCH_ASSOC);

    echo json_encode(array('success' => true, 'itens' => $itens));

} catch (PDOException $e) {
    echo json_encode(array('success' => false, 'message' => $e->getMessage()));
}
?>