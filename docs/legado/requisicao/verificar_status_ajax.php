<?php
// Arquivo: verificar_status_ajax.php
// PHP 5.6 Compatível

session_start();

// Inclui sua conexão com o banco (onde está a variável $pdo_mysql)
require_once 'config.php';

// Verifica se o ID foi enviado
if (isset($_GET['id_req'])) {
    
    $id_requisicao = $_GET['id_req'];

    try {
        // Prepara a busca na tabela 'requisicao' baseada no ID
        $stmt = $pdo_mysql->prepare("SELECT status FROM requisicao WHERE id = ?");
        $stmt->execute(array($id_requisicao));
        
        $resultado = $stmt->fetch();

        if ($resultado) {
            // Remove espaços em branco antes de enviar
            echo trim($resultado['status']); 
        } else {
            // Se não achar a requisição, retorna vazio ou erro
            echo "Erro: Nao encontrado";
        }

    } catch (PDOException $e) {
        // Em caso de erro no banco, não quebra o JS, apenas não retorna nada
        echo ""; 
    }
}
?>