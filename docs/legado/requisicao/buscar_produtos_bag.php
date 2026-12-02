<?php
header('Content-Type: application/json');
require_once 'config.php';

// 1. Pega o termo de busca real, sem os '%'
$raw_term = isset($_GET['term']) ? trim($_GET['term']) : '';

// 2. VERIFICAÇÃO DE SEGURANÇA: Só continua se o termo tiver 3 ou mais caracteres
if (strlen($raw_term) < 3) {
    // Se não tiver, retorna um array vazio. O JavaScript já evita isso, mas é uma boa prática.
    echo json_encode([]);
    exit;
}

// 3. Adiciona os wildcards '%' para a busca com LIKE
$search_term = '%' . $raw_term . '%';

try {
    // 4. CONSULTA CORRIGIDA
    //    - Adicionamos a busca pelo termo digitado em CODIGOPRD ou NOMEFANTASIA
    //    - Usamos placeholders (?) para segurança
    $sql = "SELECT  CODIGOPRD, NOMEFANTASIA, DESCRICAO, TPRODUTODEF.CODUNDCONTROLE as UNIDADE
            FROM TPRODUTO 
            INNER JOIN TPRODUTODEF ON TPRODUTODEF.IDPRD = TPRODUTO.IDPRD
            WHERE 
                CODCOLPRD = '2' 
                AND (CODIGOPRD >= '11' AND CODIGOPRD <= '17') -- Mantive sua regra de range. Nota: Se CODIGOPRD for numérico, remova as aspas.
                AND INATIVO = '0'
                AND (CODIGOPRD LIKE ? OR NOMEFANTASIA LIKE ?) -- Busca pelo termo digitado
            ORDER BY CODIGOPRD";

    $stmt = $pdo_sql_server->prepare($sql);
    
    // 5. EXECUÇÃO CORRIGIDA
    //    - Passamos os parâmetros que correspondem aos placeholders (?) na query
    $stmt->execute([$search_term, $search_term]);
    
    $produtos = $stmt->fetchAll(PDO::FETCH_ASSOC);

    $results = [];
    foreach ($produtos as $produto) {
        // Formato esperado pelo jQuery UI Autocomplete
        $results[] = [
            'label' => $produto['CODIGOPRD'] . ' - ' . $produto['NOMEFANTASIA'], // O que o usuário vê na lista
            'value' => $produto['CODIGOPRD'], // O valor que vai para o campo de código
            'desc'  => $produto['DESCRICAO'],  // Descrição para preencher outro campo
            'unid'  => $produto['UNIDADE']
        ];
    }

    echo json_encode($results);

} catch (PDOException $e) {
    // Em caso de erro, retorna um JSON vazio
    http_response_code(500);
    echo json_encode(['error' => 'Erro ao buscar produtos: ' . $e->getMessage()]);
}