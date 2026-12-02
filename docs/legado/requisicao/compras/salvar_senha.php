<?php
session_start();
include '/../config.php'; // <--- ADICIONADO: Necessário para conectar ao banco

// Pegar a senha enviada
$senha_digitada = $_POST['senha'];

// --- IMPORTANTE: Altere aqui ---
// Mapeia senhas para IDs de usuário específicos
$senhas_especiais = array(
    '***' => 7, // Ex: Senha "compras123" loga como ID 60
    '***' => 6  // Ex: Senha "financeiro45" loga como ID 65
);
// --- Fim da alteração ---

$id_usuario_para_logar = null;

// Verifica se a senha digitada está no nosso mapa
if (isset($senhas_especiais[$senha_digitada])) {
    $id_usuario_para_logar = $senhas_especiais[$senha_digitada];
}

// Se encontramos um ID correspondente
if ($id_usuario_para_logar !== null) {
    try {
        // Busca o nome e o ID do usuário no banco
        $stmt = $pdo_mysql->prepare("SELECT id, nome FROM usuarios WHERE id = :id");
        $stmt->execute(array(':id' => $id_usuario_para_logar));
        $usuario = $stmt->fetch(PDO::FETCH_ASSOC);

        if ($usuario) {
            // Se o usuário existe, salva os dados na sessão
            $_SESSION['logado'] = true;
            $_SESSION['usuario_id'] = $usuario['id'];
            $_SESSION['nome'] = $usuario['nome'];
            
            header("Location: home.php");
            exit();
            
        } else {
            // O ID no mapa não existe no banco
            header("Location: senha.php?erro=2"); // Erro de "usuário não encontrado"
            exit();
        }

    } catch (PDOException $e) {
        die("Erro de banco de dados: " . $e->getMessage());
    }
    
} else {
    // Se a senha não bateu com nenhuma do mapa
    header("Location: senha.php?erro=1"); // Erro de "senha incorreta"
    exit();
}
?>
