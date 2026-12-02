<?php
session_start();
if (!isset($_SESSION['usuario_id'])) {
    header("Location: /requisicao/login_email.php");
    exit();
}

// 🔹 Inclui o config.php (para usar $conn)
require_once __DIR__ . '/config.php';

$id_item = isset($_GET['id_item']) ? $_GET['id_item'] : '';
$id_req  = isset($_GET['id_req'])  ? $_GET['id_req']  : '';


if (!$id_item || !$id_req) {
    die("Parâmetros inválidos.");
}

$stmt = $conn->prepare("SELECT * FROM requisicao_itens WHERE id = ?");
$stmt->bind_param("i", $id_item);
$stmt->execute();
$item = $stmt->get_result()->fetch_assoc();
$stmt->close();
$conn->close();

if (!$item) die("Item não encontrado.");
?>

<!DOCTYPE html>
<html lang="pt-br">
<head>
    <meta charset="UTF-8">
    <title>Editar Item</title>
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css" rel="stylesheet">
</head>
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
            padding-bottom: 80px;
        }

        /* Cards e Containers */
        .card {
            border: none;
            border-radius: 12px;
            background-color: var(--glass-bg);
            box-shadow: 0 6px 12px rgba(0,0,0,0.15);
            margin-bottom: 1.5rem;
        }

        .card-header-custom {
            padding: 1rem 1.5rem;
            border-bottom: 1px solid var(--border-soft);
            background: white;
            border-radius: 12px 12px 0 0;
            display: flex;
            align-items: center;
            justify-content: space-between;
        }

        .header-dark {
            background: #212529;
            color: white;
        }

        /* Tabela */
        .table-custom thead th {
            background-color: #343a40;
            color: white;
            border: none;
            font-weight: 600;
            text-transform: uppercase;
            font-size: 0.85rem;
            padding: 12px;
        }

        .table-custom tbody tr:hover {
            background-color: #f8f9fa;
        }

        /* Formulário */
        fieldset {
            border: 1px solid #dee2e6 !important;
            border-radius: 8px;
            padding: 1.5rem !important;
            background: #fff;
            margin-bottom: 1rem;
        }

        legend {
            font-size: 0.9rem;
            font-weight: 700;
            color: #d14b0dff;
            text-transform: uppercase;
            padding: 0 10px;
            width: auto;
            background: white;
            border: 1px solid #dee2e6;
            border-radius: 4px;
        }

        .form-label {
            font-weight: 600;
            font-size: 0.9rem;
            color: #555;
            margin-bottom: 0.2rem;
        }

        .form-control:focus {
            border-color: #003680;
            box-shadow: 0 0 0 0.25rem rgba(0, 54, 128, 0.15);
        }

        /* Estilo específico para o input do Solicitante */
        .input-solicitante {
            border: 1px dashed #ccc;
            background-color: transparent;
            font-weight: bold;
            color: #212529;
            padding: 2px 5px;
            border-radius: 4px;
            transition: all 0.3s;
        }
        
        .input-solicitante:focus {
            border: 1px solid #003680;
            background-color: #fff;
            outline: none;
        }

        .input-solicitante:hover {
            border-color: #999;
            background-color: rgba(255,255,255,0.5);
        }

        /* Readonly Field Style */
        input[readonly], textarea[readonly] {
            background-color: #e9ecef !important;
            color: #6c757d;
            cursor: not-allowed;
            font-weight: 500;
        }

        /* Autocomplete Style */
        .ui-autocomplete {
            z-index: 9999 !important;
            max-height: 300px;
            overflow-y: auto;
            overflow-x: hidden;
            border-radius: 0 0 8px 8px;
            box-shadow: 0 5px 15px rgba(0,0,0,0.2);
            border: 1px solid #ccc;
        }
        .ui-menu-item .ui-menu-item-wrapper {
            padding: 10px 15px;
            border-bottom: 1px solid #f0f0f0;
            font-size: 0.95rem;
        }
        .ui-state-active, .ui-widget-content .ui-state-active {
            background: #f79d69ff !important;
            border: 1px solid #003680 !important;
            color: white !important;
        }

        .btn-custom-lg {
            padding: 10px 25px;
            font-weight: 600;
            border-radius: 8px;
            background-color: #ed630b;
        }
</style>
<body class="bg-light">

    <div class="container py-5">
        <div class="text-center mb-4">
            <h2 class="fw-bold " style="color: orange">Editar Item da Requisição</h2>
            <p class="text" style="color: white">Requisição <strong>#<?php echo htmlspecialchars($id_req); ?></strong></p>
        </div>

        <div class="card shadow-sm">
            <div class="card-body p-4">
                <form action="atualizar_item.php" method="POST">
                    <input type="hidden" name="id_item" value="<?php echo $item['id']; ?>">
                    <input type="hidden" name="id_requisicao" value="<?php echo $id_req; ?>">

                    <div class="mb-3">
                        <label class="form-label">Código do Produto</label>
                        <input type="text" name="codigo_produto" class="form-control" readonly required value="<?php echo htmlspecialchars($item['codigo_produto']); ?>">
                    </div>
                    <div class="mb-3">
                        <label class="form-label">Nome do Produto</label>
                        <textarea name="nome_produto" class="form-control" rows="2" readonly required><?php echo htmlspecialchars($item['nome_produto']); ?></textarea>
                    </div>
                    <div class="mb-3">
                        <label class="form-label">Quantidade</label>
                        <input type="number" name="quantidade" class="form-control" value="<?php echo $item['quantidade']; ?>" maxlength="9" min="0" max="100000" required>
                    </div>
                    <div class="mb-3">
                        <label class="form-label">Unidade de Medida</label>
                        <input type="text" name="unidade_medida" class="form-control" readonly value="<?php echo $item['unidade_medida']; ?>" required>
                    </div>
                    <div class="mb-3">
                        <label class="form-label">Marca / Modelo / Observações</label>
                        <input type="text" name="marca_modelo_obs" class="form-control" maxlength="30" required value="<?php echo htmlspecialchars($item['marca_modelo_obs']); ?>">
                    </div>
                    <div class="mb-3">
                        <label class="form-label">N° Equipamento</label>
                        <input type="text" name="equipamento_num" class="form-control" required placeholder="SEM = 0" maxlength="30" value="<?php echo htmlspecialchars($item['equipamento_num']); ?>">
                    </div>
                    <div class="mb-3">
                        <label class="form-label">Data da Necessidade</label>
                        <input type="date" name="data_necessidade" class="form-control" min="<?php echo date("Y-m-d"); ?>" value="<?php echo htmlspecialchars($item['data_necessidade']); ?>">
                    </div>
                    <div class="mb-3">
                        <label class="form-label"><b>Descrição de Uso</b></label>
                        <input type="text" name="descricao_uso" class="form-control" maxlength="160" required value="<?php echo htmlspecialchars($item['descricao_uso']); ?>">
                    </div>

                    <div class="d-flex justify-content-between align-items-center">
    <!-- Botão Voltar -->
    <a href="adicionar_item.php?id_req=<?php echo urlencode($id_req); ?>" class="btn btn-secondary">
        ← Voltar
    </a>

    <div class="d-flex gap-2">
        <!-- Botão Excluir -->
        <a href="remover_item.php?id_item_req=<?php echo urlencode($item['id']); ?>&id_req=<?php echo urlencode($id_req); ?>"
           class="btn btn-danger"
           onclick="return confirm('Tem certeza que deseja excluir este item?');">
            Excluir item
        </a>

        <!-- Botão Atualizar -->
        <button type="submit" class="btn btn-success">
            Atualizar
        </button>
    </div>
</div>

                </form>
            </div>
        </div>
    </div>

</body>
</html>
