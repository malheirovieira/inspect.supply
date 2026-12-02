<?php
session_start();
// Ajuste o caminho do config conforme sua estrutura de pastas, se necessário
include dirname(dirname(__FILE__)) . '/../config.php'; 

// Verificação de segurança
if (!isset($_SESSION['usuario_id'])) {
    header("Location: ../senha.php");
    exit;
}


if (!isset($_GET['id_req'])) {
    die("ID da requisição não fornecido.");
}

$id_req = $_GET['id_req'];

// Busca dados do Cabeçalho da Requisição
$sql_cabecalho = "SELECT r.*, 
                  CASE WHEN r.manutencao = 1 THEN r.manutencao_nome ELSE r.solicitante END AS solicitante_final
                  FROM requisicao r WHERE r.id = :id";
$stmt = $pdo_mysql->prepare($sql_cabecalho);
$stmt->execute(array(':id' => $id_req));
$req = $stmt->fetch(PDO::FETCH_ASSOC);

if (!$req) {
    die("Requisição não encontrada.");
}

// Busca os Itens (Já traz a coluna 'imagem' devido ao SELECT *)
$sql_itens = "SELECT * FROM requisicao_itens WHERE id_requisicao = :id";
$stmt_itens = $pdo_mysql->prepare($sql_itens);
$stmt_itens->execute(array(':id' => $id_req));
$itens = $stmt_itens->fetchAll(PDO::FETCH_ASSOC);
?>
<!DOCTYPE html>
<html lang="pt-BR">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Detalhes dos Itens - <?= htmlspecialchars($id_req) ?></title>
    <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css" rel="stylesheet">
    <link href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.3/font/bootstrap-icons.css" rel="stylesheet">
    <style>
       body {
         background: linear-gradient(135deg, #003680, #09194eff);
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
            margin-bottom: 30px;
        }
        .table th, .table td { vertical-align: middle; }
        
        /* Estilo para a miniatura da imagem na tabela (opcional) */
        .btn-ver-foto {
            border-radius: 50px;
            padding: 5px 10px;
        }
    </style>
</head>
<body>
<nav class="navbar navbar-expand-lg navbar-dark bg-dark shadow">
    <div class="container-fluid">
        <a class="navbar-brand" href="#">Detalhes da Entrega</a>
    </div>
</nav>

<div class="container" id="a">
    <div class="d-flex justify-content-between align-items-center mb-4">
        <h3>Requisição: <strong><?= htmlspecialchars($req['id']) ?></strong></h3>
        <a href="javascript:history.back()" class="btn btn-secondary"><i class="bi bi-arrow-left"></i> Voltar</a>
    </div>

    <div class="row mb-4">
        <div class="col-md-4">
            <strong>Solicitante:</strong> <?= htmlspecialchars($req['solicitante_final']) ?>
        </div>
        <div class="col-md-4">
            <strong>Departamento:</strong> <?= htmlspecialchars($req['departamento']) ?>
        </div>
        <div class="col-md-4">
            <strong>Status Atual:</strong> 
            <span class="badge bg-<?= ($req['status'] == 'Concluido' ? 'success' : ($req['status'] == 'Parcial' ? 'warning' : 'primary')) ?>">
                <?= htmlspecialchars($req['status']) ?>
            </span>
        </div>
    </div>

    <h5 class="mb-3 border-bottom pb-2">Itens e Quantidades Recebidas</h5>

    <div class="table-responsive">
        <table class="table table-bordered table-hover">
            <thead class="table-light">
                <tr>
                    <th>Código</th>
                    <th class="text-center">Foto</th> <th>Produto / Descrição</th>
                    <th class="text-center">Unid.</th>
                    <th class="text-center">Qtd. Solicitada</th>
                    <th class="text-center">Qtd. Recebida</th>
                    <th class="text-center">Data Chegada</th> 
                    <th class="text-center">Status Item</th>
                </tr>
            </thead>
            <tbody>
                <?php foreach ($itens as $item): ?>
                    <?php 
                        $solicitado = (float)$item['quantidade'];
                        
                        if ($req['status'] == 'Concluido') {
                            $recebido = $solicitado;
                        } else {
                            $recebido = (float)$item['quantidade_recebida'];
                        }
                        
                        $classeLinha = '';
                        $statusItem = 'Pendente';
                        $corBadge = 'secondary';

                        if ($recebido >= $solicitado && $solicitado > 0) {
                            $classeLinha = 'table-success'; 
                            $statusItem = 'Entregue';
                            $corBadge = 'success';
                        } elseif ($recebido > 0 && $recebido < $solicitado) {
                            $classeLinha = 'table-warning'; 
                            $statusItem = 'Parcial';
                            $corBadge = 'warning text-dark';
                        }

                        $dataItemFormatada = '-';
                        if (!empty($item['data_item']) && $item['data_item'] != '0000-00-00') {
                            $dataItemFormatada = date('d/m/Y', strtotime($item['data_item']));
                        }
                    ?>
                    <tr class="<?= $classeLinha ?>">
                        <td><?= htmlspecialchars($item['codigo_produto']) ?></td>
                        
                        <td class="text-center">
                            <?php if (!empty($item['imagem'])): ?>
                                <button type="button" class="btn btn-sm btn-outline-primary btn-ver-foto" 
                                        data-bs-toggle="modal" 
                                        data-bs-target="#modalImagemItem"
                                        data-caminho="<?= htmlspecialchars($item['imagem']) ?>"
                                        data-nome="<?= htmlspecialchars($item['nome_produto']) ?>">
                                    <i class="bi bi-camera-fill"></i>
                                </button>
                            <?php else: ?>
                                <span class="text-muted opacity-25"><i class="bi bi-camera-video-off"></i></span>
                            <?php endif; ?>
                        </td>
                        <td>
                            <strong><?= htmlspecialchars($item['nome_produto']) ?></strong><br>
                            <small class="text-muted"><?= htmlspecialchars($item['descricao_uso']) ?></small>
                        </td>
                        <td class="text-center"><?= htmlspecialchars($item['unidade_medida']) ?></td>
                        <td class="text-center fw-bold"><?= number_format($solicitado, 2, ',', '.') ?></td>
                        <td class="text-center fw-bold"><?= number_format($recebido, 2, ',', '.') ?></td>
                        <td class="text-center"><?= $dataItemFormatada ?></td> 
                        <td class="text-center">
                            <span class="badge bg-<?= $corBadge ?>"><?= $statusItem ?></span>
                        </td>
                    </tr>
                <?php endforeach; ?>
            </tbody>
        </table>
    </div>
</div>


<div class="modal fade" id="modalImagemItem" tabindex="-1" aria-labelledby="modalLabel" aria-hidden="true">
  <div class="modal-dialog modal-dialog-centered modal-lg">
    <div class="modal-content">
      <div class="modal-header">
        <h5 class="modal-title" id="modalLabel">
            <i class="bi bi-image me-2"></i> Visualizar Item
        </h5>
        <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
      </div>
      <div class="modal-body text-center bg-light">
        <h6 id="tituloProdutoModal" class="mb-3 text-dark fw-bold"></h6>
        
        <div class="img-container p-2 border rounded bg-white">
            <img src="" id="imgItemFull" class="img-fluid" style="max-height: 500px;" alt="Imagem do produto">
        </div>
        
        <div id="msgSemImagem" style="display:none;" class="alert alert-warning mt-3">
            Imagem não encontrada no servidor.
        </div>
      </div>
      <div class="modal-footer">
        <a href="" id="linkDownloadImg" target="_blank" class="btn btn-primary">
            <i class="bi bi-box-arrow-up-right"></i> Abrir Original
        </a>
        <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Fechar</button>
      </div>
    </div>
  </div>
</div>

<script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/js/bootstrap.bundle.min.js"></script>

<script>
    // Script para passar os dados do botão para o Modal
    var modalImagem = document.getElementById('modalImagemItem');
    
    modalImagem.addEventListener('show.bs.modal', function (event) {
        // Botão que acionou o modal
        var button = event.relatedTarget;
        
        // Extrai infos dos atributos data-*
        var caminhoImagem = button.getAttribute('data-caminho');
        var nomeProduto = button.getAttribute('data-nome');
        
        // Elementos do Modal
        var modalTitle = modalImagem.querySelector('#tituloProdutoModal');
        var imgTag = modalImagem.querySelector('#imgItemFull');
        var linkTag = modalImagem.querySelector('#linkDownloadImg');
        var msgErro = modalImagem.querySelector('#msgSemImagem');

        // Atualiza conteúdo
        modalTitle.textContent = nomeProduto;
        
        // Tenta carregar a imagem
        imgTag.src = caminhoImagem;
        imgTag.style.display = 'inline-block';
        msgErro.style.display = 'none';
        
        // Atualiza link de download/abrir
        linkTag.href = caminhoImagem;

        // Tratamento simples de erro ao carregar imagem
        imgTag.onerror = function() {
            imgTag.style.display = 'none';
            msgErro.style.display = 'block';
            msgErro.textContent = 'Erro ao carregar imagem: ' + caminhoImagem;
        };
    });
</script>

</body>
</html>