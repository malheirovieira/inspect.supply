<?php
session_start();
include 'config.php'; // Sua conexão PDO ($pdo_mysql)
require 'enviar_email.php'; 

// Função auxiliar para exibir a tela de resposta bonita
function exibirMensagem($titulo, $mensagem, $corTitulo, $linkTexto, $linkHref) {
    ?>
    <!DOCTYPE html>
    <html lang="pt-BR">
    <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <title><?php echo htmlspecialchars($titulo); ?></title>
        <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css" rel="stylesheet">
        <style>
             body { background: linear-gradient(135deg, #003680, #09194eff); height: 100vh; display: flex; align-items: center; justify-content: center; color: white; }
            .msg-container { background: white; color: #333; padding: 40px; border-radius: 12px; max-width: 400px; text-align: center; box-shadow: 0 10px 25px rgba(0,0,0,0.3); }
            h1 { color: <?php echo $corTitulo; ?>; font-size: 24px; margin-bottom: 20px; }
            .btn-custom { background-color: #ed630b; color: white; border: none; padding: 10px 20px; border-radius: 5px; text-decoration: none; display: inline-block; margin-top: 20px; }
            .btn-custom:hover { background-color: #b95712; color: white; }
        </style>
    </head>
    <body>
        <div class="msg-container">
            <h1><?php echo $titulo; ?></h1>
            <p><?php echo $mensagem; ?></p>
            <a class="btn-custom" href="<?php echo $linkHref; ?>"><?php echo $linkTexto; ?></a>
        </div>
    </body>
    </html>
    <?php
    exit;
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $email = filter_input(INPUT_POST, 'email', FILTER_SANITIZE_EMAIL);

    if ($email) {
        // 1. Verificar se o usuário existe (PDO)
        $sql = "SELECT id, nome, usuario FROM usuarios WHERE email = ? LIMIT 1";
        $stmt = $pdo_mysql->prepare($sql);
        $stmt->execute([$email]);
        $usuario = $stmt->fetch(PDO::FETCH_ASSOC);

        if ($usuario) {
            // 2. Gerar senha aleatória compatível com PHP 5.6
            // Gera uma string de 8 caracteres
            $novaSenha = substr(md5(uniqid(mt_rand(), true)), 0, 8);
            
            // 3. Criptografar em MD5 para salvar no banco
            $senhaHash = md5($novaSenha);

            // 4. Atualizar no Banco (PDO)
            $updateSql = "UPDATE usuarios SET senha = ?, senha_temporaria = 1 WHERE id = ?";
            $updateStmt = $pdo_mysql->prepare($updateSql);
            
            if ($updateStmt->execute([$senhaHash, $usuario['id']])) {
                
                // 5. Preparar o E-mail
                $assunto = "Recuperacao de Senha - Sistema de Requisição";
                $mensagemEmail = "
                    <div style='font-family: Arial, sans-serif; color: #333;'>
                        <h2 style='color: #0C1949;'>Olá, {$usuario['nome']}!</h2>
                        <p>Recebemos uma solicitação para redefinir sua senha.</p>
                        <hr>
                        <p><strong>Usuário:</strong> {$usuario['usuario']}</p>
                        <p><strong>Nova Senha Temporária:</strong> <span style='background: #eee; padding: 5px 10px; font-size: 16px; font-weight: bold; color: #E0711D;'>{$novaSenha}</span></p>
                        <hr>
                        <p>Por favor, faça login e altere esta senha o mais rápido possível.</p>
                        <p><em>Sistema de Requisição</em></p>
                    </div>
                ";

                // 6. Enviar
                $enviado = enviarEmail($email, $assunto, $mensagemEmail);

                if ($enviado === true) {
                    exibirMensagem("Sucesso!", "Uma nova senha foi enviada para o seu e-mail.", "#ed630b", "Voltar ao Login", "login_email.php");
                } else {
                    exibirMensagem("Erro no Envio", "Não foi possível enviar o e-mail. Erro: $enviado", "red", "Tentar Novamente", "esqueci_senha.php");
                }

            } else {
                exibirMensagem("Erro no Banco", "Erro ao atualizar a senha no banco de dados.", "red", "Tentar Novamente", "esqueci_senha.php");
            }

        } else {
            // Segurança: Mensagem genérica ou específica (optei por genérica para não revelar usuários, mas pode alterar)
            exibirMensagem("Atenção", "E-mail não encontrado em nossa base de dados.", "#0C1949", "Tentar Novamente", "esqueci_senha.php");
        }
    } else {
        exibirMensagem("Inválido", "Por favor, digite um e-mail válido.", "red", "Voltar", "esqueci_senha.php");
    }
} else {
    header("Location: esqueci_senha.php");
    exit;
}
?>