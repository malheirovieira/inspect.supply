<?php
session_start();
include 'config.php'; // conexão PDO em $pdo_mysql

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $email = filter_input(INPUT_POST, 'email', FILTER_SANITIZE_EMAIL);
    $senha_digitada = $_POST['senha']; 

    if ($email && $senha_digitada) {
        // ADICIONEI: 'senha_temporaria' no SELECT
        $sql = "SELECT id, usuario, nome, tipo, senha, senha_temporaria FROM usuarios WHERE email = ? AND requisicao = 1 LIMIT 1";
        $stmt = $pdo_mysql->prepare($sql);
        $stmt->execute([$email]);

        $usuario = $stmt->fetch(PDO::FETCH_ASSOC);

        if ($usuario) {
            // Verifica MD5
            if (md5($senha_digitada) === $usuario['senha']) {
                
                // Cria a sessão básica
                $_SESSION['usuario_id'] = $usuario['id'];
                $_SESSION['usuario'] = $usuario['usuario'];
                $_SESSION['nome'] = $usuario['nome'];
                $_SESSION['tipo'] = $usuario['tipo'];

                // --- LÓGICA DA SENHA TEMPORÁRIA ---
                if ($usuario['senha_temporaria'] == 1) {
                    // Se for temporária, força ir para a tela de troca
                    header("Location: nova_senha.php");
                    exit;
                } else {
                    // Se for normal, vai para a home
                    header("Location: home.php");
                    exit;
                }

            } else {
                echo "<script>alert('Senha incorreta.'); window.location.href='login_email.php';</script>";
            }
        } else {
            echo "<script>alert('Usuário não encontrado ou sem permissão.'); window.location.href='login_email.php';</script>";
        }
    } else {
        echo "<script>alert('Preencha todos os campos.'); window.location.href='login_email.php';</script>";
    }
} else {
    header("Location: login_email.php");
    exit;
}
?>