<?php
session_start();
include 'config.php'; // conexão PDO

// Verifica se está logado
if (!isset($_SESSION['usuario_id'])) {
    header("Location: login_email.php");
    exit;
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $nova_senha = $_POST['nova_senha'];
    $confirma_senha = $_POST['confirma_senha'];
    $usuario_id = $_SESSION['usuario_id'];

    // Validações básicas
    if (empty($nova_senha) || empty($confirma_senha)) {
        echo "<script>alert('Preencha todos os campos.'); window.location.href='nova_senha.php';</script>";
        exit;
    }

    if ($nova_senha !== $confirma_senha) {
        echo "<script>alert('As senhas não coincidem.'); window.location.href='nova_senha.php';</script>";
        exit;
    }

    // Opcional: Verificar tamanho mínimo da senha
    if (strlen($nova_senha) < 4) {
        echo "<script>alert('A senha deve ter pelo menos 4 caracteres.'); window.location.href='nova_senha.php';</script>";
        exit;
    }

    // Atualiza no banco: define nova senha MD5 e remove flag de temporária
    $sql = "UPDATE usuarios SET senha = ?, senha_temporaria = 0 WHERE id = ?";
    $stmt = $pdo_mysql->prepare($sql);
    
    // Criptografa a nova senha com MD5
    $nova_senha_md5 = md5($nova_senha);

    if ($stmt->execute([$nova_senha_md5, $usuario_id])) {
        echo "<script>alert('Senha atualizada com sucesso!'); window.location.href='home.php';</script>";
    } else {
        echo "<script>alert('Erro ao atualizar senha.'); window.location.href='nova_senha.php';</script>";
    }

} else {
    header("Location: nova_senha.php");
    exit;
}
?>