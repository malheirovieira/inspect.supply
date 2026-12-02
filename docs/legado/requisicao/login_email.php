<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Login do Sistema</title>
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
    .form-container h2 {
      margin-bottom: 20px;
      color: #0C1949;
    }
    .btn-primary {
      background-color: #ed630b;
      border: none;
    }
    .btn-primary:hover {
      background-color: #7c3508ff;
    }
  </style>
</head>
<body>

  <div class="form-container">
    <h2 class="text-center"><i class="bi bi-person-circle me-2"></i>Acesso ao Sistema</h2>
    <form action="salvar_email.php" method="POST">
      
      <div class="mb-3">
        <label for="email" class="form-label">E-mail corporativo</label>
        <div class="input-group">
            <span class="input-group-text"><i class="bi bi-envelope"></i></span>
            <input type="email" class="form-control" id="email" name="email" placeholder="nome@empresa.com.br" required>
        </div>
      </div>

      <div class="mb-3">
        <label for="senha" class="form-label">Senha</label>
        <div class="input-group">
            <span class="input-group-text"><i class="bi bi-lock"></i></span>
            <input type="password" class="form-control" id="senha" name="senha" placeholder="Sua senha" required>
        </div>
      </div>
      <a href="esqueci_senha.php">Esqueceu a senha?</a>
      <div class="d-grid">
        <button type="submit" class="btn btn-primary">Entrar</button>
      </div>
    </form>
  </div>

  <script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/js/bootstrap.bundle.min.js"></script>
</body>
</html>