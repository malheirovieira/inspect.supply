<?php

// 1. Inclui o autoload do Composer para carregar a biblioteca Mpdf
require_once __DIR__ . '/vendor/autoload.php';

// #############################################################################
// >>> CONEXÃO <<<
// #############################################################################

session_start();
if (!isset($_SESSION['usuario_id'])) {
    header("Location: /requisicao/login_email.php");
    exit();
}

// Inclui o config.php (para usar $conn)
require_once __DIR__ . '/config.php';

// --- VALIDAÇÃO E BUSCA DOS DADOS ---
$id_requisicao = isset($_GET['id_req']) ? $_GET['id_req'] : '';
if ($id_requisicao === '') {
    die("ID da requisição não fornecido!");
}

// Busca os dados principais da requisição
$stmt_req = $conn->prepare("SELECT * FROM requisicao WHERE id = ?");
$stmt_req->bind_param("s", $id_requisicao);
$stmt_req->execute();
$resultado_req = $stmt_req->get_result();
if ($resultado_req->num_rows === 0) die("Erro: Requisição com ID $id_requisicao não encontrada.");
$requisicao = $resultado_req->fetch_assoc();
$stmt_req->close();

// Se for manutenção, ajusta solicitante
if (isset($requisicao['manutencao']) && $requisicao['manutencao'] == 1 && !empty($requisicao['manutencao_nome'])) {
    $requisicao['solicitante'] = $requisicao['manutencao_nome'];
}

// Busca itens (O ORDER BY id ASC garante que o primeiro inserido venha primeiro)
$stmt_itens = $conn->prepare("
    SELECT * FROM requisicao_itens
    WHERE id_requisicao = ?
    ORDER BY id ASC
");
$stmt_itens->bind_param("s", $id_requisicao);
$stmt_itens->execute();
$resultado_itens = $stmt_itens->get_result();
$itens_requisicao = $resultado_itens->fetch_all(MYSQLI_ASSOC);
$stmt_itens->close();
$conn->close();

// --- ADIÇÃO DO SEQUENCIAL ---
// Adiciona o sequencial (1, 2, 3...) em cada item
$contador_seq = 1;
foreach ($itens_requisicao as $key => $item) {
    $itens_requisicao[$key]['seq_item'] = $contador_seq++;
}

// --- PREPARAÇÃO DOS DADOS PARA O HTML ---

// Formata o ID numérico
$id_req_numerico = preg_replace('/^[A-Za-z]+-/', '', $requisicao['id']);


// -------------------------------------

$data_req_formatada = date("d/m/Y H:i:s", strtotime($requisicao['data_requisicao']));
$solicitante = htmlspecialchars(mb_strtoupper($requisicao['solicitante'], 'UTF-8'));
$departamento = htmlspecialchars(mb_strtoupper($requisicao['departamento'], 'UTF-8'));

// Variável original para lógica de logo (mantém como está no banco por enquanto)
$empresa_raw = $requisicao['empresa']; 

$observacao = htmlspecialchars(mb_strtoupper($requisicao['observacao'], 'UTF-8'));

// Processamento dos itens e descrição de uso
$itens_html = '';
$descricao_uso_html = '';
$tem_descricao = false;

foreach ($itens_requisicao as $item) {
    $descricao = isset($item['descricao_uso']) ? trim(mb_strtoupper($item['descricao_uso'], 'UTF-8')) : '';    
    if ($descricao !== '') {
        if (!$tem_descricao) {
            $descricao_uso_html .= '
            <table>
              <tr>
                <th class="descricao-uso" style="width: 15%; white-space: nowrap;">CÓD. PRODUTO</th>
                <th class="descricao-uso">DESCRIÇÃO DO USO</th>
              </tr>';
            $tem_descricao = true;
        }
        
        $codigo_item = strval($item['codigo_produto']);
        $codigo_formatado = $codigo_item;

        $descricao_uso_html .= "
        <tr>
            <td style='text-align: center; white-space: nowrap;'>" . htmlspecialchars($codigo_formatado) . "</td>
            <td>" . htmlspecialchars($descricao) . "</td>
        </tr>";
    }
}

// Lógica de Logo
$logo_html = '';
if ($empresa_raw === 'Engebag') {
    $logo_html = '<img src="img/logo_engebag.png" alt="Logo Engebag">';
} elseif ($empresa_raw === 'BagCleaner') {
    $logo_html = '<img src="img/logo_bagcleaner.png" alt="Logo BagCleaner">';
} elseif ($empresa_raw === 'Iraflex') {
    $logo_html = '<img src="img/logo_iraflex.png" alt="Logo Iraflex">';
} else {
    $logo_html = '<img src="img/logo_padrao.png" alt="Logo">';
}

// Lógica de FM
$fm_html = '';
if ($empresa_raw === 'Engebag') {
 $fm_html = '<p>FM-203 REQUISIÇÃO DE COMPRAS REV.00 18/07/2024</p>'; 
}  else {
    $fm_html = '';
}

if ($tem_descricao) {
    $descricao_uso_html .= '</table>';
}

if (!empty($itens_requisicao)) {
    foreach ($itens_requisicao as $item) {
        $codigo_item = strval($item['codigo_produto']);
        $codigo_formatado = $codigo_item;

        $data_nec = ($item['data_necessidade'] !== '0000-00-00' && !empty($item['data_necessidade']))
            ? date("d/m/Y", strtotime($item['data_necessidade']))
            : '';

        $nome_produto_html = htmlspecialchars($item['nome_produto']);

        // ADICIONADO white-space: nowrap nas colunas que não devem quebrar
        $itens_html .= "
        <tr>
            <td style='text-align: center; font-weight: bold;'>{$item['seq_item']}</td>
            <td style='text-align: center; white-space: nowrap;'>" . htmlspecialchars($codigo_formatado) . "</td>
            <td>" . $nome_produto_html . "</td>
            <td style='text-align: center; white-space: nowrap;'>{$item['quantidade']}</td>
            <td style='text-align: center; white-space: nowrap;'>{$item['unidade_medida']}</td>
            <td>" . htmlspecialchars(mb_strtoupper($item['marca_modelo_obs'])) . "</td>
            <td style='white-space: nowrap;'>" . htmlspecialchars(mb_strtoupper($item['local_uso'])) . "</td>
            <td style='text-align: center; white-space: nowrap;'>" . ($item['equipamento_num'] != 0 ? htmlspecialchars($item['equipamento_num']) : '') . "</td>
            <td style='text-align: center; white-space: nowrap;'>{$data_nec}</td>
        </tr>
        ";
    }
} else {
    $itens_html = '';
}


// --- ALTERAÇÃO AQUI: TRATAMENTO DO NOME DA EMPRESA PARA EXIBIÇÃO ---
if ($empresa_raw == 'BagCleaner') {
    $empresa_exibicao = 'BAG CLEANER';
} else {
    $empresa_exibicao = mb_strtoupper($empresa_raw, 'UTF-8');
}
$empresa = htmlspecialchars($empresa_exibicao);
// -------------------------------------------------------------------


// --- MONTAGEM DO HTML FINAL ---
$html = <<<HTML
<!DOCTYPE html>
<html lang="pt-br">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Requisição de Compra</title>
  <style>
    body { font-family: Arial, sans-serif; background-color: white; margin: 0; padding: 20px; text-transform: uppercase !important; }
    .logo { display: flex; justify-content: space-between; align-items: center; }
    .logo img { height: 60px; }
    h1 { text-align: center; font-size: 20px; margin-bottom: 10px; }
    .requisicao-numero { text-align: right; font-size: 18px; font-weight: bold; border: 1px solid black; padding: 5px 10px; display: inline-block; margin-top: 5px; }
    table { width: 100%; border-collapse: collapse; margin-top: 15px; }
    th, td { border: 1px solid black; padding: 8px; text-align: left; font-size: 13px; }
    th { background-color: #dff9fa; text-align: center; }
    .descricao-uso { background-color: #dff9fa; font-weight: bold; text-align: center; }
    .observacao { margin-top: 20px; font-size: 13px; }
    .texto-vermelho { margin-top: 20px; color: red; font-weight: bold; text-align: center; font-size: 12px; }
    @media print { body { background: white; margin: 0; } .logo img { height: 50px; } }
  </style>
</head>
<body>
  <div class="logo">
  {$logo_html}
    <div>
      <div class="requisicao-numero">REQUISIÇÃO DE COMPRA Nº {$id_req_numerico}</div>
    </div>
  </div>

  <table>
    <tr>
      <th>DATA:</th> <td>{$data_req_formatada}</td>
      <th>SOLICITANTE:</th> <td>{$solicitante}</td>
    </tr>
    <tr>
      <th>DEPTO.:</th> <td>{$departamento}</td>
      <th>EMPRESA:</th> <td>{$empresa}</td>
    </tr>
  </table>

  <table>
  <tr>
    <th style="width: 5%; white-space: nowrap; text-align: center;">ITEM</th>
    <th style="white-space: nowrap;">CÓD. PRODUTO</th>
    <th>DESCRIÇÃO ITEM</th>
    <th style="white-space: nowrap;">QTDE</th>
    <th style="white-space: nowrap;">MEDIDA</th>
    <th>MARCA / MODELO</th>
    <th style="white-space: nowrap;">LOCAL DE USO</th>
    <th style="white-space: nowrap;">EQUIP. Nº</th>
    <th style="white-space: nowrap;">DATA DA NECESSIDADE</th>
  </tr>
  $itens_html
</table>

$descricao_uso_html

<div class="observacao">
  <strong>Observação:</strong><br>
  {$observacao}
</div>

  <br>
    {$fm_html}
</body>
</html>
HTML;

// --- GERAÇÃO DO PDF ---
$isRascunho = (isset($requisicao['status']) && strtolower($requisicao['status']) === 'rascunho');

try {
    $mpdf = new \Mpdf\Mpdf(array(
        'mode' => 'utf-8',
        'format' => 'A4',
        'margin_left' => 12,
        'margin_right' => 12,
        'margin_top' => 7,
        'margin_bottom' => 5
    ));

    // Se for rascunho, adiciona marca d'água
    if ($isRascunho) {
        $mpdf->SetWatermarkText('RASCUNHO - NÃO OFICIAL');
        $mpdf->showWatermarkText = true;
        $mpdf->watermarkTextAlpha = 0.30;
    }

    $mpdf->WriteHTML($html);

    // Nome do arquivo
    $status_texto = $isRascunho ? "[RASCUNHO]" : "[SOLICITADO]";
    $nome_arquivo = $id_req_numerico .  " - REQUISICAO DE COMPRAS - " . $solicitante .  ".pdf";

    $mpdf->Output($nome_arquivo, 'I');

} catch (\Mpdf\MpdfException $e) {
    echo "Erro ao gerar o PDF: " . $e->getMessage();
}