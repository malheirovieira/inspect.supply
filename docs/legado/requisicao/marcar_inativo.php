<?php
session_start();

// Verifica se o usuário está logado
if (!isset($_SESSION['usuario_id'])) {
    die("Acesso negado. Por favor, faça o login.");
}

// Verifica se o ID da requisição foi fornecido na URL
if (!isset($_GET['id_req'])) {
    die("ID da requisição não fornecido.");
}

$id_requisicao = $_GET['id_req'];

// 🔹 Inclui o arquivo de configuração (traz $conn)
require_once __DIR__ . '/config.php';

// 🔹 Inicia a transação
$conn->autocommit(FALSE);
$conn->begin_transaction();

try {
    // PASSO 1: Remover primeiro os registros da tabela filha (requisicao_itens)
    $stmt_itens = $conn->prepare("DELETE FROM requisicao_itens WHERE id_requisicao = ?");
    $stmt_itens->bind_param("s", $id_requisicao);
    $stmt_itens->execute();
    $stmt_itens->close();

    // PASSO 2: Remover o registro da tabela principal (requisicao)
    $stmt_req = $conn->prepare("DELETE FROM requisicao WHERE id = ?");
    $stmt_req->bind_param("s", $id_requisicao);
    $stmt_req->execute();
    $stmt_req->close();

    // PASSO 3: Confirmar as alterações
    $conn->commit();

    $_SESSION['feedback_message'] = "Requisição " . htmlspecialchars($id_requisicao) . " e seus itens foram removidos com sucesso.";

} catch (Exception $e) {
    // PASSO 4: Reverter alterações em caso de erro
    $conn->rollback();
    $_SESSION['feedback_message'] = "Erro ao remover a requisição: " . $e->getMessage();
}

// Fechar conexão (opcional — o PHP encerra automaticamente)
$conn->close();

// Redireciona para a página inicial
header("Location: home.php");
exit();
?>
