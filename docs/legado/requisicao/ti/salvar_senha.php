<?php
session_start();

// Senha fixa definida no sistema
$senhaCorreta = "***"; // ← Altere para a senha que quiser

if ($_POST['senha'] === $senhaCorreta) {
    $_SESSION['logado'] = true;
    header("Location: home.php");
    exit();
} else {
    header("Location: senha.php?erro=1");
    exit();
}
