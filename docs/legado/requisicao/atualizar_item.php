<?php
session_start();
if (!isset($_SESSION['usuario_id'])) {
    header("Location: /requisicao/login_email.php");
    exit();
}

require_once 'config.php'; // usa PDO

// Dados do formulário
$id_item = isset($_POST['id_item']) ? $_POST['id_item'] : null;
$id_requisicao = isset($_POST['id_requisicao']) ? $_POST['id_requisicao'] : null;
$quantidade = isset($_POST['quantidade']) ? $_POST['quantidade'] : null;
$marca_modelo_obs = isset($_POST['marca_modelo_obs']) ? $_POST['marca_modelo_obs'] : null;
$equipamento_num = isset($_POST['equipamento_num']) ? $_POST['equipamento_num'] : null;
$data_necessidade = isset($_POST['data_necessidade']) ? $_POST['data_necessidade'] : null;
$descricao_uso = isset($_POST['descricao_uso']) ? $_POST['descricao_uso'] : null;
$nome_produto = isset($_POST['nome_produto']) ? $_POST['nome_produto'] : null;

if (!$id_item || !$id_requisicao) {
    die("Dados inválidos.");
}

// Atualização
$stmt = $pdo_mysql->prepare("
    UPDATE requisicao_itens 
    SET quantidade = ?, 
        marca_modelo_obs = ?, 
        equipamento_num = ?, 
        data_necessidade = ?, 
        descricao_uso = ?, 
        nome_produto = ?
    WHERE id = ?
");

if ($stmt->execute(array(
    $quantidade,
    $marca_modelo_obs,
    $equipamento_num,
    $data_necessidade,
    $descricao_uso,
    $nome_produto,
    $id_item
))) {
    header("Location: adicionar_item.php?id_req=" . urlencode($id_requisicao) . "&atualizado=1");
    exit();
} else {
    echo "Erro ao atualizar item.";
}
?>
