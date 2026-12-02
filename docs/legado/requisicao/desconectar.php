<?php
session_start();
session_unset();
session_destroy();
header("Location: login_email.php"); // Redireciona para a tela de login
exit;
?>
