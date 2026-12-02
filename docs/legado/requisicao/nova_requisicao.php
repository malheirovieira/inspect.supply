<?php
ini_set('display_errors', 1);
ini_set('display_startup_errors', 1);
error_reporting(E_ALL);

session_start();
include 'config.php'; // Inclui conexão $pdo_mysql

if (!isset($_SESSION['usuario_id'])) {
    header("Location: login_email.php");
    exit;
}

$usuario_id = $_SESSION['usuario_id'];
$nome_usuario = isset($_SESSION['nome']) ? $_SESSION['nome'] : 'Usuário';

// ---------------------------------------------------------
// Busca dados do usuário (Departamento e Empresa Padrão)
// ---------------------------------------------------------
$stmt = $pdo_mysql->prepare("
    SELECT d.nome AS departamento_nome, u.empresa AS empresa_usuario
    FROM usuarios u
    LEFT JOIN departamentos d ON u.departamento_id = d.id
    WHERE u.id = ?
");
$stmt->bindValue(1, $usuario_id, PDO::PARAM_INT);
$stmt->execute();
$dados_usuario = $stmt->fetch(PDO::FETCH_ASSOC);

$departamento_nome = isset($dados_usuario['departamento_nome']) ? $dados_usuario['departamento_nome'] : 'Não informado';
$empresa_usuario = isset($dados_usuario['empresa_usuario']) ? $dados_usuario['empresa_usuario'] : '';

$mensagem = '';

// ---------------------------------------------------------
// PROCESSAMENTO DO FORMULÁRIO
// ---------------------------------------------------------
if ($_SERVER["REQUEST_METHOD"] == "POST") {

    $servidor = "localhost";
    $usuario_bd = "***";
    $senha_bd = "***";
    $banco = "sistema_chamados";

    // Conexão MySQLi (Compatível com PHP 5.6)
    $conn = new mysqli($servidor, $usuario_bd, $senha_bd, $banco);
    if ($conn->connect_error) {
        die("Falha na conexão: " . $conn->connect_error);
    }
    $conn->set_charset("utf8mb4");

    $departamento = $_POST["departamento"];
    $empresa = $_POST["empresa"]; 
    $solicitante = $_POST["solicitante"];
    $data_requisicao = gmdate('Y-m-d H:i:s', time() - 3 * 3600); // Fuso Brasil
    
    // Ano atual com 2 dígitos (Ex: 26 para 2026)
    $ano_atual = date('y');

    // ---------------------------------------------------------
    // 1. VERIFICAÇÃO: Se já existe rascunho vazio desta empresa
    // ---------------------------------------------------------
    $sql_verifica = "
        SELECT r.id 
        FROM requisicao r
        LEFT JOIN requisicao_itens ri ON r.id = ri.id_requisicao
        WHERE r.id_usuario = ? 
          AND r.status = 'Rascunho'
          AND r.empresa = ?  
        GROUP BY r.id
        HAVING COUNT(ri.id) = 0
        LIMIT 1";
        
    $stmt_verifica = $conn->prepare($sql_verifica);
    $stmt_verifica->bind_param("is", $usuario_id, $empresa); 
    $stmt_verifica->execute();
    $resultado_verifica = $stmt_verifica->get_result();

    if ($resultado_verifica->num_rows > 0) {
        $row = $resultado_verifica->fetch_assoc();
        $id_rascunho = $row['id'];
        
        $mensagem = "<div class='alert alert-warning'>Você já possui um rascunho vazio para a empresa <strong>$empresa</strong> (<strong>#$id_rascunho</strong>).<br> 
                     <a href='adicionar_item.php?id_req=" . urlencode($id_rascunho) . "'>Clique aqui para continuar editando</a>.</div>";
        
        $stmt_verifica->close();
        
    } else {
        $stmt_verifica->close();

        // ---------------------------------------------------------
        // 2. BUSCA O MENOR NÚMERO DISPONÍVEL (Buraco/Sequência)
        // ---------------------------------------------------------
        
        // Padrão de busca para o ano atual (Ex: '%/26')
        $padrao_ano = "%/" . $ano_atual;
        $sql_ids = "SELECT id FROM requisicao WHERE empresa = ? AND id LIKE ?";
        
        $stmt_ids = $conn->prepare($sql_ids);
        $stmt_ids->bind_param("ss", $empresa, $padrao_ano);
        $stmt_ids->execute();
        $res_ids = $stmt_ids->get_result();
        
        $numeros_usados = array();
        
        while ($row = $res_ids->fetch_assoc()) {
            // O ID vem como: Engebag-0001/26
            
            // Explode pelo traço para separar empresa do número/ano
            $partes_traco = explode('-', $row['id']);
            
            if (count($partes_traco) >= 2) {
                // Pega a última parte (0001/26)
                $parte_numero_ano = end($partes_traco); 
                
                // Explode pela barra (0001 e 26)
                $partes_barra = explode('/', $parte_numero_ano);
                
                if (count($partes_barra) >= 1) {
                    // intval("0001") retorna 1. Isso garante que a lógica funcione
                    // mesmo com zeros à esquerda no banco.
                    $numero = intval($partes_barra[0]); 
                    $numeros_usados[$numero] = true;
                }
            }
        }
        $stmt_ids->close();

        // Procura o primeiro número livre começando do 1
        $proximo_numero = 1;
        while (isset($numeros_usados[$proximo_numero])) {
            $proximo_numero++; 
        }

        // ---------------------------------------------------------
        // 3. MONTA O ID FINAL COM ZEROS À ESQUERDA
        // ---------------------------------------------------------
        // str_pad garante 4 dígitos preenchendo com '0' à esquerda
        // Ex: 1 vira "0001", 45 vira "0045"
        
        $numero_formatado = str_pad($proximo_numero, 4, '0', STR_PAD_LEFT);
        
        // Resultado: Engebag-0001/26
        $id_personalizado = $empresa . '-' . $numero_formatado . '/' . $ano_atual;


        // ---------------------------------------------------------
        // 4. VERIFICA LIMITE DE RASCUNHOS
        // ---------------------------------------------------------
        $stmt_limite = $conn->prepare("SELECT COUNT(*) AS total FROM requisicao WHERE id_usuario = ? AND status = 'Rascunho'");
        $stmt_limite->bind_param("i", $usuario_id);
        $stmt_limite->execute();
        $res_limite = $stmt_limite->get_result();
        $dados_limite = $res_limite->fetch_assoc();
        $stmt_limite->close();

        if ($dados_limite['total'] >= 3) {
             echo "<script>
                    alert('Você já possui 3 requisições em Rascunho. Conclua ou exclua uma delas antes de criar outra.');
                    window.location.href = 'home.php';
                   </script>";
             exit;
        }

        // ---------------------------------------------------------
        // 5. INSERE NO BANCO
        // ---------------------------------------------------------
        $observacao = '';
        $sql_insert = "INSERT INTO requisicao (id, data_requisicao, departamento, empresa, solicitante, observacao, id_usuario)
                       VALUES (?, ?, ?, ?, ?, ?, ?)";
                       
        $stmt_insert = $conn->prepare($sql_insert);
        
        if ($stmt_insert) {
            $stmt_insert->bind_param("ssssssi", $id_personalizado, $data_requisicao, $departamento, $empresa, $solicitante, $observacao, $usuario_id);

            if ($stmt_insert->execute()) {
                // Sucesso
                header("Location: adicionar_item.php?id_req=" . urlencode($id_personalizado));
                exit();
            } else {
                if ($conn->errno == 1062) {
                    $mensagem = "<div class='alert alert-danger'>A requisição <strong>$id_personalizado</strong> acabou de ser usada por outro usuário. Tente novamente.</div>";
                } else {
                    $mensagem = "<div class='alert alert-danger'>Erro ao criar requisição: " . $stmt_insert->error . "</div>";
                }
            }
            $stmt_insert->close();
        } else {
            $mensagem = "<div class='alert alert-danger'>Erro SQL: " . $conn->error . "</div>";
        }
    }
    $conn->close();
}
?>

<!DOCTYPE html>
<html lang="pt-BR">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Nova Requisição de Compra</title>
    <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css" rel="stylesheet">
    <link href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.3/font/bootstrap-icons.css" rel="stylesheet">

    <style>
        body {
            font-family: Arial, sans-serif;
            background: linear-gradient(135deg, #003680, #09194eff);
            min-height: 100vh;
            display: flex;
            align-items: center;
            justify-content: center;
        }
        .container {
            background: #fff;
            padding: 30px;
            border-radius: 8px;
            box-shadow: 0 4px 15px rgba(0,0,0,0.2);
            width: 100%;
            max-width: 500px;
        }
        h1 {
            color: #ed630b;
            text-align: center;
            margin-bottom: 25px;
            font-size: 24px;
        }
        label {
            font-weight: bold;
        }
        .btn-criar {
            background-color: #ed630b;
            border: none;
            color: white;
            width: 100%;
            padding: 10px;
            font-weight: bold;
            margin-top: 10px;
        }
        .btn-criar:hover {
            background-color: #d15409;
            color: white;
        }
        .btn-voltar {
            background-color: #186bcaff;
            border: none;
            color: white;
            width: 100%;
            padding: 10px;
            font-weight: bold;
            margin-top: 10px;
            text-decoration: none;
            display: block;
            text-align: center;
        }
        .btn-voltar:hover {
            background-color: #0f54a3;
            color: white;
        }
        .radio-option {
            margin-right: 15px;
            cursor: pointer;
            font-weight: normal;
        }
    </style>
</head>
<body>

<div class="container">
    <h1><i class="bi bi-cart-plus"></i> Nova Requisição</h1>

    <?php if (!empty($mensagem)) echo $mensagem; ?>

    <form action="" method="post" onsubmit="return confirmarCriacao();">

        <div class="mb-3">
            <label for="solicitante" class="form-label">Solicitante</label>
            <input type="text" class="form-control" id="solicitante" name="solicitante" value="<?= htmlspecialchars($nome_usuario) ?>" readonly>
        </div>

        <div class="mb-3">
            <label for="departamento" class="form-label">Departamento</label>
            <input type="text" class="form-control" id="departamento" name="departamento" value="<?= htmlspecialchars($departamento_nome) ?>" readonly>
        </div>

        <div class="mb-4">
            <label class="form-label d-block">Empresa:</label>
            
            <?php 
            $pode_engebag = ($empresa_usuario === 'e' || $empresa_usuario === 'eb' || $empresa_usuario === 'Engebag' || empty($empresa_usuario));
            $pode_bag = ($empresa_usuario === 'b' || $empresa_usuario === 'eb' || $empresa_usuario === 'BagCleaner' || empty($empresa_usuario));
            ?>

            <?php if ($pode_engebag): ?>
            <div class="form-check form-check-inline">
                <input class="form-check-input" type="radio" name="empresa" id="engebag" value="Engebag" required>
                <label class="form-check-label radio-option" for="engebag">Engebag</label>
            </div>
            <?php endif; ?>

            <?php if ($pode_bag): ?>
            <div class="form-check form-check-inline">
                <input class="form-check-input" type="radio" name="empresa" id="bagcleaner" value="BagCleaner" required>
                <label class="form-check-label radio-option" for="bagcleaner">Bag Cleaner</label>
            </div>
            <?php endif; ?>
        </div>

        <button type="submit" class="btn btn-criar">CRIAR REQUISIÇÃO</button>
        <a href="home.php" class="btn btn-voltar">VOLTAR AO INÍCIO</a>
    </form>
</div>

<script>
function confirmarCriacao() {
    var radios = document.getElementsByName('empresa');
    var selecionado = false;
    for (var i = 0; i < radios.length; i++) {
        if (radios[i].checked) {
            selecionado = true;
            break;
        }
    }
    
    if (!selecionado) {
        alert("Por favor, selecione uma empresa.");
        return false;
    }
    return confirm("Confirma a criação da nova requisição?");
}
</script>

<script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/js/bootstrap.bundle.min.js"></script>
</body>
</html>