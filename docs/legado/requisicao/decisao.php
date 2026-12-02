<?php
session_start();

// Verifica se está logado
if (!isset($_SESSION['usuario_id'])) {
    header("Location: /requisicao/login_email.php");
    exit();
}

// Verifica se recebeu o ID
$id_requisicao = isset($_GET['id_req']) ? $_GET['id_req'] : '';

if ($id_requisicao === '') {
    // Se não tiver ID, manda volta pro menu para evitar erro
    header("Location: home.php");
    exit();
}
?>

<!DOCTYPE html>
<html lang="pt-br">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Requisição Confirmada</title>
    <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css" rel="stylesheet">
    <link href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.3/font/bootstrap-icons.css" rel="stylesheet">
    
    <style>
        :root {
            --primary-gradient: linear-gradient(135deg, #003680, #09194eff);
            --glass-bg: rgba(255, 255, 255, 0.98);
            --border-soft: #e0e0e0;
        }

        body {
            background: var(--primary-gradient);
            min-height: 100vh;
            color: #333;
            font-family: 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 20px;
        }

        .card {
            border: none;
            border-radius: 12px;
            background-color: var(--glass-bg);
            box-shadow: 0 10px 25px rgba(0,0,0,0.25);
            width: 100%;
            max-width: 500px;
            overflow: hidden;
        }

        .card-header-custom {
            padding: 1.5rem;
            background: #212529; /* header-dark */
            color: white;
            text-align: center;
            border-bottom: 1px solid var(--border-soft);
        }

        .btn-custom-lg {
            padding: 12px 25px;
            font-weight: 600;
            border-radius: 8px;
            width: 100%;
            margin-bottom: 10px;
            transition: transform 0.2s;
        }

        .btn-custom-lg:hover {
            transform: translateY(-2px);
        }

        .icon-success {
            font-size: 5rem;
            color: #198754; /* Bootstrap success color */
            animation: pop-in 0.5s cubic-bezier(0.175, 0.885, 0.32, 1.275);
        }

        @keyframes pop-in {
            0% { transform: scale(0); opacity: 0; }
            100% { transform: scale(1); opacity: 1; }
        }
    </style>
</head>
<body>

    <div class="card">
        <div class="card-header-custom">
            <h4 class="mb-0 text-uppercase fw-bold"><i class="bi bi-send-check me-2"></i> Enviado!</h4>
        </div>
        
        <div class="card-body p-5 text-center">
            
            <div class="mb-4">
                <i class="bi bi-check-circle-fill icon-success"></i>
            </div>

            <h3 class="fw-bold text-dark mb-2">Requisição Confirmada</h3>
            <p class="text-muted mb-4">
                A requisição <strong>#<?php echo htmlspecialchars($id_requisicao); ?></strong> foi registrada e enviada para o departamento de compras com sucesso.
            </p>

            <hr class="my-4">

            <p class="fw-bold text-secondary mb-3">O que deseja fazer agora?</p>

            <div class="d-grid gap-2">
                <a href="gerar_pdf.php?id_req=<?php echo urlencode($id_requisicao); ?>" target="_blank" class="btn btn-dark btn-custom-lg shadow-sm">
                    <i class="bi bi-file-earmark-pdf me-2"></i> Visualizar Documento (PDF)
                </a>

                <a href="home.php" class="btn btn-outline-primary btn-custom-lg">
                    <i class="bi bi-house-door me-2"></i> Voltar ao Menu Principal
                </a>
            </div>

        </div>
    </div>

<script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/js/bootstrap.bundle.min.js"></script>
</body>
</html>