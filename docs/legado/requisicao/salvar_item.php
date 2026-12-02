<?php
session_start();
if (!isset($_SESSION['usuario_id'])) {
    die("Erro: Usuário não logado.");
}

require_once 'config.php';

// Verifica se os dados foram enviados
if ($_SERVER['REQUEST_METHOD'] == 'POST') {
    
    $id_requisicao = $_POST['id_requisicao'];
    $codigo_produto = $_POST['codigo_produto'];
    $nome_produto = $_POST['nome_produto'];
    $quantidade = str_replace(',', '.', $_POST['quantidade']); // Garante decimal com ponto
    $unidade = $_POST['unidade_medida'];
    $data_nec = $_POST['data_necessidade'];
    
    // Logica Equipamento
    $equipamento = 0;
    if (isset($_POST['equipamento_num']) && $_POST['equipamento_num'] != '') {
        $equipamento = $_POST['equipamento_num'];
    }

    $marca_modelo = $_POST['marca_modelo_obs'];
    $local_uso = $_POST['local_uso'];
    $descricao = $_POST['descricao_uso'];
    
    // --- LÓGICA DE UPLOAD DE IMAGEM ---
    $caminho_imagem_banco = NULL;

    if (isset($_FILES['item_imagem']) && $_FILES['item_imagem']['error'] === 0) {
        $extensoes_permitidas = array("jpg", "jpeg", "png", "gif", "bmp");
        $info_arquivo = pathinfo($_FILES['item_imagem']['name']);
        $extensao = strtolower($info_arquivo['extension']);

        if (in_array($extensao, $extensoes_permitidas)) {
            // Pasta onde salvar (Crie esta pasta 'uploads' na raiz ou ajuste o caminho)
            $pasta_destino = "uploads/itens/"; 
            
            // Verifica se pasta existe, se não, tenta criar
            if (!file_exists($pasta_destino)) {
                mkdir($pasta_destino, 0777, true);
            }

            // Gera nome único: ID_REQ + COD_PROD + TIMESTAMP + EXT
            $novo_nome = $id_requisicao . "_" . $codigo_produto . "_" . time() . "." . $extensao;
            // Sanitiza nome para evitar caracteres especiais no sistema de arquivos
            $novo_nome = preg_replace('/[^a-zA-Z0-9_.-]/', '', $novo_nome);
            
            $destino_final = $pasta_destino . $novo_nome;

            if (move_uploaded_file($_FILES['item_imagem']['tmp_name'], $destino_final)) {
                $caminho_imagem_banco = $destino_final;
            } else {
                echo "Erro: Falha ao mover o arquivo de imagem.";
                exit;
            }
        } else {
            echo "Erro: Formato de imagem inválido. Use JPG, PNG ou GIF.";
            exit;
        }
    }
    // ----------------------------------

    try {
        $sql = "INSERT INTO requisicao_itens (
                    id_requisicao, codigo_produto, nome_produto, quantidade, 
                    unidade_medida, data_necessidade, equipamento_num, 
                    marca_modelo_obs, local_uso, descricao_uso, imagem, data_item
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())";
        
        $stmt = $pdo_mysql->prepare($sql);
        $stmt->execute(array(
            $id_requisicao,
            $codigo_produto,
            $nome_produto,
            $quantidade,
            $unidade,
            $data_nec,
            $equipamento,
            $marca_modelo,
            $local_uso,
            $descricao,
            $caminho_imagem_banco // Salva o caminho ou NULL
        ));

        // Sucesso - não retorna nada para o JS recarregar a página
        
    } catch (PDOException $e) {
        echo "Erro ao salvar no banco: " . $e->getMessage();
    }
}
?>