<?php
// Carrega o PHPMailer. Ajuste o caminho se necessário (ex: 'vendor/autoload.php' ou 'PHPMailer/PHPMailerAutoload.php')
// Como é PHP 5.6 antigo, talvez você esteja usando require 'PHPMailerAutoload.php';
require 'PHPMailer/PHPMailerAutoload.php'; 

function enviarEmail($destinatario, $assunto, $corpoHTML) {
    $mail = new PHPMailer;

    // Configurações do servidor SMTP
    $mail->isSMTP();
    $mail->Host       = 'smtp.gmail.com'; 
    $mail->SMTPAuth   = true;
    $mail->Username   = '***';
    $mail->Password   = '***'; // App Password
    $mail->SMTPSecure = 'tls'; 
    $mail->Port       = 587;   

    // Configurações da mensagem
    $mail->setFrom('***', 'Sistema de Chamados');
    $mail->addAddress($destinatario); 
    
    $mail->isHTML(true); 
    $mail->CharSet = 'UTF-8';
    $mail->Subject = $assunto;
    $mail->Body    = $corpoHTML;
    $mail->AltBody = strip_tags($corpoHTML); // Texto puro para clientes sem HTML

    if(!$mail->send()) {
        return $mail->ErrorInfo; // Retorna o erro se falhar
    } else {
        return true; // Retorna true se sucesso
    }
}
?>