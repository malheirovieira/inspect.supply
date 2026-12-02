<?php
session_start();
session_unset();
session_destroy();
header("Location: senha.php"); // Redireciona para a tela de login
exit;
?>
