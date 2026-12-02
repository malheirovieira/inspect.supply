<?php
session_start();
// Caminho do Include (PHP 5.6)
include dirname(__FILE__) . '/../config.php'; // Ajuste o caminho se necessário

// --- Verificação de Segurança (Simples) ---


$mensagem_sucesso = '';
$mensagem_erro = '';

// --- Lógica para Processar Ações (Adicionar, Editar, Excluir) ---

// Excluir Usuário (via GET - simples, mas POST seria mais seguro)
if (isset($_GET['acao']) && $_GET['acao'] === 'delete' && isset($_GET['id'])) {
    $id_para_excluir = filter_var($_GET['id'], FILTER_VALIDATE_INT);
    if ($id_para_excluir) {
        // Evita que o usuário se auto-exclua (opcional)
        if ($id_para_excluir == $_SESSION['usuario_id']) {
             $mensagem_erro = "Você não pode excluir sua própria conta.";
        } else {
            try {
                $sql = "DELETE FROM usuarios WHERE id = :id";
                $stmt = $pdo_mysql->prepare($sql);
                $stmt->execute(array(':id' => $id_para_excluir));
                
                if ($stmt->rowCount() > 0) {
                     // Redireciona para limpar os parâmetros GET e mostrar a msg
                    header("Location: gerenciar_usuarios.php?sucesso=" . urlencode("Usuário excluído com sucesso!"));
                    exit();
                } else {
                    $mensagem_erro = "Usuário não encontrado ou já excluído.";
                }
            } catch (PDOException $e) {
                // Em produção, logar o erro em vez de exibir
                $mensagem_erro = "Erro ao excluir usuário: " . $e->getMessage(); 
            }
        }
    } else {
        $mensagem_erro = "ID inválido para exclusão.";
    }
}

// Adicionar ou Editar Usuário (via POST)
if ($_SERVER['REQUEST_METHOD'] === 'POST' && isset($_POST['acao'])) {
    
    // --- Adicionar Novo Usuário ---
    if ($_POST['acao'] === 'add') {
        $usuario = trim($_POST['usuario']);
        $nome = trim($_POST['nome']);
        $email = trim($_POST['email']);
        $senha = $_POST['senha']; // Senha crua

        // Validações básicas
        if (empty($usuario) || empty($nome) || empty($email) || empty($senha)) {
            $mensagem_erro = "Todos os campos são obrigatórios para adicionar.";
        } elseif (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
             $mensagem_erro = "Formato de e-mail inválido.";
        } else {
            try {
                // Verifica se usuário ou email já existem
                $sql_check = "SELECT id FROM usuarios WHERE usuario = :usuario OR email = :email";
                $stmt_check = $pdo_mysql->prepare($sql_check);
                $stmt_check->execute(array(':usuario' => $usuario, ':email' => $email));
                if ($stmt_check->fetch()) {
                    $mensagem_erro = "Nome de usuário ou e-mail já cadastrado.";
                } else {
                    // Hash da senha (requer PHP >= 5.5)
                    $hash_senha = password_hash($senha, PASSWORD_DEFAULT);

                    $sql = "INSERT INTO usuarios (usuario, nome, email, senha) 
                            VALUES (:usuario, :nome, :email, :senha)";
                    $stmt = $pdo_mysql->prepare($sql);
                    $stmt->execute(array(
                        ':usuario' => $usuario,
                        ':nome' => $nome,
                        ':email' => $email,
                        ':senha' => $hash_senha 
                    ));
                    $mensagem_sucesso = "Usuário adicionado com sucesso!";
                }
            } catch (PDOException $e) {
                $mensagem_erro = "Erro ao adicionar usuário: " . $e->getMessage();
            }
        }
    }

    // --- Editar Usuário Existente ---
    elseif ($_POST['acao'] === 'edit') {
        $id_usuario = filter_var($_POST['id_usuario'], FILTER_VALIDATE_INT);
        $usuario = trim($_POST['usuario']);
        $nome = trim($_POST['nome']);
        $email = trim($_POST['email']);
        $senha = $_POST['senha']; // Senha crua (opcional)

        // Validações básicas
        if (!$id_usuario || empty($usuario) || empty($nome) || empty($email)) {
            $mensagem_erro = "ID, Usuário, Nome e E-mail são obrigatórios para editar.";
        } elseif (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
             $mensagem_erro = "Formato de e-mail inválido.";
        } else {
             try {
                 // Verifica duplicidade (excluindo o próprio usuário)
                $sql_check = "SELECT id FROM usuarios WHERE (usuario = :usuario OR email = :email) AND id != :id";
                $stmt_check = $pdo_mysql->prepare($sql_check);
                $stmt_check->execute(array(':usuario' => $usuario, ':email' => $email, ':id' => $id_usuario));
                 if ($stmt_check->fetch()) {
                    $mensagem_erro = "Nome de usuário ou e-mail já cadastrado por outro usuário.";
                } else {
                    // Monta a query base
                    $sql = "UPDATE usuarios SET usuario = :usuario, nome = :nome, email = :email";
                    $params_update = array(
                        ':usuario' => $usuario,
                        ':nome' => $nome,
                        ':email' => $email,
                        ':id' => $id_usuario
                    );

                    // Adiciona a senha SÓ se uma nova foi digitada
                    if (!empty($senha)) {
                        $hash_senha = password_hash($senha, PASSWORD_DEFAULT);
                        $sql .= ", senha = :senha";
                        $params_update[':senha'] = $hash_senha;
                    }

                    $sql .= " WHERE id = :id";
                    $stmt = $pdo_mysql->prepare($sql);
                    $stmt->execute($params_update);
                    
                    // Verifica se algo foi realmente alterado
                    if ($stmt->rowCount() > 0 || empty($senha) /* Considera sucesso se só dados iguais foram enviados sem senha*/) {
                        $mensagem_sucesso = "Usuário atualizado com sucesso!";
                    } else {
                         // Pode acontecer se os dados enviados forem idênticos aos existentes
                        $mensagem_erro = "Nenhuma alteração detectada ou usuário não encontrado.";
                    }
                }
            } catch (PDOException $e) {
                $mensagem_erro = "Erro ao editar usuário: " . $e->getMessage();
            }
        }
    }
}

// --- Busca a Lista de Usuários (APÓS as ações) ---
try {
    $stmt_list = $pdo_mysql->query("SELECT id, usuario, nome, email FROM usuarios ORDER BY nome ASC");
    $usuarios = $stmt_list->fetchAll(PDO::FETCH_ASSOC);
} catch (PDOException $e) {
    $mensagem_erro = "Erro ao buscar usuários: " . $e->getMessage();
    $usuarios = array(); // Array vazio para evitar erro no foreach
}

// Pega mensagem de sucesso da URL (após redirect)
if (isset($_GET['sucesso'])) {
    $mensagem_sucesso = htmlspecialchars($_GET['sucesso']);
}

?>
<!DOCTYPE html>
<html lang="pt-BR">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Gerenciar Usuários</title>
    <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css" rel="stylesheet">
    <link href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.3/font/bootstrap-icons.css" rel="stylesheet">
    <style>
         body {
      background: linear-gradient(135deg, rgba(40, 58, 160, 1), #09194eff);
      min-height: 100vh;
      color: white;
    }
        #a {
            background-color: white;
            color: black;
            width: 100%;
            border-radius: 10px;
            padding: 30px;
            margin-top: 30px;
        }
        .form-label {
            font-weight: bold;
        }
        .btn-pdf {
            background-color: #dc3545;
            color: white;
        }
        .btn-pdf:hover {
            background-color: #b02a37;
        }
        .modal-body .text-dark { color: #212529 !important; }
        .table th { background-color: #343a40; color: white; }
    </style>
</head>
<body>
<nav class="navbar navbar-expand-lg navbar-dark bg-dark shadow">
    <div class="container-fluid">
        <a class="navbar-brand" href="home.php">TI</a>
         <a href="home.php" class="btn btn-secondary">Voltar</a> 
    </div>
</nav>

<div id="a" class="container"> 
    <h3 class="mb-4">Gerenciar Usuários</h3>

    <?php if (!empty($mensagem_sucesso)): ?>
        <div class="alert alert-success"><?= $mensagem_sucesso ?></div>
    <?php endif; ?>
    <?php if (!empty($mensagem_erro)): ?>
        <div class="alert alert-danger"><?= $mensagem_erro ?></div>
    <?php endif; ?>

    <div class="mb-3 text-end">
        <button type="button" class="btn btn-primary" data-bs-toggle="modal" data-bs-target="#modalAddUser">
            <i class="bi bi-plus-circle"></i> Adicionar Usuário
        </button>
    </div>

    <div class="table-responsive">
        <table class="table table-bordered table-hover align-middle">
            <thead>
                <tr>
                    <th>ID</th>
                    <th>Usuário (Login)</th>
                    <th>Nome de Exibição</th>
                    <th>E-mail</th>
                    <th>Ações</th>
                </tr>
            </thead>
            <tbody>
                <?php if (empty($usuarios)): ?>
                    <tr>
                        <td colspan="5" class="text-center">Nenhum usuário encontrado.</td>
                    </tr>
                <?php else: ?>
                    <?php foreach ($usuarios as $user): ?>
                    <tr>
                        <td><?= $user['id'] ?></td>
                        <td><?= htmlspecialchars($user['usuario']) ?></td>
                        <td><?= htmlspecialchars($user['nome']) ?></td>
                        <td><?= htmlspecialchars($user['email']) ?></td>
                        <td class="d-flex gap-1">
                            <button type="button" class="btn btn-sm btn-warning btn-edit" 
                                    data-bs-toggle="modal" 
                                    data-bs-target="#modalEditUser"
                                    data-id="<?= $user['id'] ?>"
                                    data-usuario="<?= htmlspecialchars($user['usuario']) ?>"
                                    data-nome="<?= htmlspecialchars($user['nome']) ?>"
                                    data-email="<?= htmlspecialchars($user['email']) ?>">
                                <i class="bi bi-pencil-square"></i> Editar
                            </button>
                            
                            <button type="button" class="btn btn-sm btn-danger btn-delete" 
                                    data-id="<?= $user['id'] ?>"
                                    data-nome="<?= htmlspecialchars($user['nome']) ?>">
                                <i class="bi bi-trash"></i> Excluir
                            </button>
                        </td>
                    </tr>
                    <?php endforeach; ?>
                <?php endif; ?>
            </tbody>
        </table>
    </div>
</div>


<div class="modal fade" id="modalAddUser" tabindex="-1" aria-labelledby="modalAddLabel" aria-hidden="true">
  <div class="modal-dialog modal-dialog-centered">
    <div class="modal-content">
      <div class="modal-header">
        <h5 class="modal-title text-dark" id="modalAddLabel">Adicionar Novo Usuário</h5>
        <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
      </div>
      <form action="gerenciar_usuarios.php" method="POST"> 
        <input type="hidden" name="acao" value="add">
        <div class="modal-body text-dark">
          <div class="mb-3">
            <label for="add_usuario" class="form-label">Usuário (para login):*</label>
            <input type="text" class="form-control" name="usuario" id="add_usuario" required>
          </div>
          <div class="mb-3">
            <label for="add_nome" class="form-label">Nome de Exibição:*</label>
            <input type="text" class="form-control" name="nome" id="add_nome" required>
          </div>
           <div class="mb-3">
            <label for="add_email" class="form-label">E-mail:*</label>
            <input type="email" class="form-control" name="email" id="add_email" required>
          </div>
           <div class="mb-3">
            <label for="add_senha" class="form-label">Senha:*</label>
            <input type="password" class="form-control" name="senha" id="add_senha" required>
          </div>
        </div>
        <div class="modal-footer">
          <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancelar</button>
          <button type="submit" class="btn btn-primary">Salvar Usuário</button>
        </div>
      </form>
    </div>
  </div>
</div>

<div class="modal fade" id="modalEditUser" tabindex="-1" aria-labelledby="modalEditLabel" aria-hidden="true">
  <div class="modal-dialog modal-dialog-centered">
    <div class="modal-content">
      <div class="modal-header">
        <h5 class="modal-title text-dark" id="modalEditLabel">Editar Usuário</h5>
        <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
      </div>
      <form action="gerenciar_usuarios.php" method="POST"> 
        <input type="hidden" name="acao" value="edit">
        <input type="hidden" name="id_usuario" id="edit_id_usuario"> 
        <div class="modal-body text-dark">
          <div class="mb-3">
            <label for="edit_usuario" class="form-label">Usuário (para login):*</label>
            <input type="text" class="form-control" name="usuario" id="edit_usuario" required>
          </div>
          <div class="mb-3">
            <label for="edit_nome" class="form-label">Nome de Exibição:*</label>
            <input type="text" class="form-control" name="nome" id="edit_nome" required>
          </div>
           <div class="mb-3">
            <label for="edit_email" class="form-label">E-mail:*</label>
            <input type="email" class="form-control" name="email" id="edit_email" required>
          </div>
           <div class="mb-3">
            <label for="edit_senha" class="form-label">Nova Senha (deixe em branco para não alterar):</label>
            <input type="password" class="form-control" name="senha" id="edit_senha" placeholder="Digite apenas se quiser mudar">
          </div>
        </div>
        <div class="modal-footer">
          <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancelar</button>
          <button type="submit" class="btn btn-primary">Salvar Alterações</button>
        </div>
      </form>
    </div>
  </div>
</div>


<script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/js/bootstrap.bundle.min.js"></script>

<script>
document.addEventListener('DOMContentLoaded', function () {
    
    // --- Lógica para popular o Modal de Edição ---
    var modalEdit = document.getElementById('modalEditUser');
    modalEdit.addEventListener('show.bs.modal', function (event) {
        var button = event.relatedTarget; // Botão que acionou o modal
        
        // Extrai dados dos atributos data-* do botão
        var id = button.getAttribute('data-id');
        var usuario = button.getAttribute('data-usuario');
        var nome = button.getAttribute('data-nome');
        var email = button.getAttribute('data-email');
        
        // Popula os campos do formulário no modal
        document.getElementById('edit_id_usuario').value = id;
        document.getElementById('edit_usuario').value = usuario;
        document.getElementById('edit_nome').value = nome;
        document.getElementById('edit_email').value = email;
        document.getElementById('edit_senha').value = ''; // Limpa campo senha
    });

    // --- Lógica para Confirmação de Exclusão ---
    var deleteButtons = document.querySelectorAll('.btn-delete');
    deleteButtons.forEach(function(button) {
        button.addEventListener('click', function(event) {
            event.preventDefault(); // Impede ação padrão do botão (caso fosse link)
            
            var id = this.getAttribute('data-id');
            var nome = this.getAttribute('data-nome');
            
            // Pergunta de confirmação
            if (confirm('Tem certeza que deseja excluir o usuário "' + nome + '" (ID: ' + id + ')? Esta ação não pode ser desfeita.')) {
                // Se confirmado, redireciona para a URL de exclusão
                window.location.href = 'gerenciar_usuarios.php?acao=delete&id=' + id;
            }
        });
    });

});
</script>

</body>
</html>