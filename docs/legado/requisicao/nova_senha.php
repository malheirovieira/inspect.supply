<?php
session_start();
// Se o usuário não estiver logado, chuta de volta para o login
if (!isset($_SESSION['usuario_id'])) {
    header("Location: login_email.php");
    exit;
}
?>
<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Definir Nova Senha</title>
  <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css" rel="stylesheet">
  <link href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.3/font/bootstrap-icons.css" rel="stylesheet">
  <style>
    body {
      background: linear-gradient(135deg, #003680, #09194eff);
      min-height: 100vh;
      color: white;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
    }
    .form-container {
      background: #ffffff;
      color: #000;
      padding: 30px;
      border-radius: 15px;
      box-shadow: 0 0 15px rgba(0, 0, 0, 0.2);
      width: 100%;
      max-width: 450px;
    }
    .form-container h2 { margin-bottom: 20px; color: #0C1949; }
    .alert-info { font-size: 0.9em; }
    .btn-primary { background-color: #ed630b; border: none; }
    .btn-primary:hover { background-color: #7c3508ff; }
  </style>
</head>
<body>

  <div class="form-container">
    <h2 class="text-center"><i class="bi bi-shield-lock-fill me-2"></i>Nova Senha</h2>
    
    <div class="alert alert-warning" role="alert">
      <i class="bi bi-exclamation-triangle-fill"></i> Você está usando uma senha temporária. Por segurança, crie uma nova senha para continuar.
    </div>

    <form action="salvar_nova_senha.php" method="POST">
      
      <div class="mb-3">
        <label for="nova_senha" class="form-label">Nova Senha</label>
        <div class="input-group">
            <span class="input-group-text"><i class="bi bi-key"></i></span>
            <input type="password" class="form-control" id="nova_senha" name="nova_senha" required>
        </div>
      </div>

      <div class="mb-3">
        <label for="confirma_senha" class="form-label">Confirmar Nova Senha</label>
        <div class="input-group">
            <span class="input-group-text"><i class="bi bi-check-lg"></i></span>
            <input type="password" class="form-control" id="confirma_senha" name="confirma_senha" required>
        </div>
      </div>

      <div class="d-grid">
        <button type="submit" class="btn btn-primary">Salvar e Entrar</button>
      </div>
    </form>
  </div>

  <script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/js/bootstrap.bundle.min.js"></script>
</body>
</html>