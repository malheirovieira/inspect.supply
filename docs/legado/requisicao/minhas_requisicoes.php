<?php

session_start();
if (!isset($_SESSION['usuario_id'])) {
    header("Location: /requisicao/login_email.php");
    exit();
} 

$nomeUsuario = isset($_SESSION['nome']) ? $_SESSION['nome'] : 'Usuário';

if (strtolower($nomeUsuario) === 'usuário') {
  header("Location: /requisicao/login_email.php");
  exit();
}
?>

<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Sistema de Requisição</title>
  <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css" rel="stylesheet">
  <link href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.3/font/bootstrap-icons.css" rel="stylesheet">
  <style>
 body {
      background: linear-gradient(135deg, #003680, #09194eff);
      min-height: 100vh;
      color: white;
    }
    .card {
      border: 1px solid black;
      border-radius: 15px;
      transition: transform 0.3s ease;
      background-color: aliceblue;
    }
    .card:hover {
      transform: translateY(-5px);
      transform: scale(1.05);
    }
    .card-title {
      font-size: 1.2rem;
    }
    
    .card-icon {
      font-size: 2.5rem;
      color: #ed630b;
    }
    .card a{
      background-color: #ed630b;
      border: 1px solid #ed630b;
    }
    .card a:hover{
            background-color: #7c3508ff;
                  border: 1px solid #ed630b;
                  transition: 0.4s;
    }
    .navbar-brand {
      font-weight: bold;
      font-size: 1.3rem;
    }
    /* NOVO: Estilo para o H2 de boas-vindas */
    .welcome-title {
        color: #0C1949; /* Cor escura para contrastar com o fundo claro */
        font-weight: 500;
    }
  </style>
</head>
<body>

  <!-- Navbar -->
  <nav class="navbar navbar-expand-lg navbar-dark  shadow">
    <div class="container-fluid">
      <a class="navbar-brand" href="#"> Requisições</a>
      <button class="navbar-toggler" type="button" data-bs-toggle="collapse" data-bs-target="#navbarNav">
        <span class="navbar-toggler-icon"></span>
      </button>
      <a href="home.php" class="btn btn-primary mt-2">Voltar</a>
    </div>
  </nav>

  <!-- Conteúdo -->
  <div class="container py-5">
    <h2 class="text-center mb-5">Minhas Requisições</h2>

    <div class="row g-5 justify-content-center">

      <!-- Nova Requisição -->
  <div class="col-sm-6 col-md-4 col-lg-3">
        <div class="card text-center p-4 bg-light text-dark">
          <div class="card-icon mb-1">
            <i class="bi bi-clipboard-minus"></i>
          </div>
          <h5 class="card-title">Rascunho</h5>
          <br>
          <a href="visualizar_rascunho.php" class="btn btn-primary">Ver</a>
        </div>
      </div>



      <div class="col-sm-6 col-md-4 col-lg-3">
        <div class="card text-center p-4 bg-light text-dark">
          <div class="card-icon mb-1">
            <i class="bi bi-clipboard"></i>
          </div>
          <h5 class="card-title">Abertas</h5>
          <br>
          <a href="visualizar_abertas.php" class="btn btn-primary">Ver</a>
        </div>
      </div>

      <!-- Minhas Requisições -->
      <div class="col-sm-6 col-md-4 col-lg-3">
        <div class="card text-center p-4 bg-light text-dark">
          <div class="card-icon mb-1">
<i class="bi bi-clipboard-fill"></i>
  </div>
          <h5 class="card-title">Compradas</h5>
             <br>
          <a href="visualizar_compradas.php" class="btn btn-primary">Ver</a>
        </div>
      </div>

    <div class="col-sm-6 col-md-4 col-lg-3">
        <div class="card text-center p-4 bg-light text-dark">
          <div class="card-icon mb-1">
            <i class="bi bi-clipboard-check-fill"></i>
 </div>
          <h5 class="card-title">Finalizadas</h5>
           
          <br>
          <a href="visualizar_concluidas.php" class="btn btn-primary">Ver</a>
        </div>
      </div>

      <!-- Minhas Requisições -->
      <div class="col-sm-6 col-md-4 col-lg-3">
        <div class="card text-center p-4 bg-light text-dark">
          <div class="card-icon mb-1">
<i class="bi bi-clipboard-x-fill"></i>
          </div>
          <h5 class="card-title">Canceladas</h5>
           <br>
          <a href="visualizar_canceladas.php" class="btn btn-primary">Ver</a>
        </div>
      </div>



    </div>
  </div>

  <script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/js/bootstrap.bundle.min.js"></script>
</body>
</html>
