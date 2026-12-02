<?php
session_start();

// Caminho do Include
include dirname(dirname(__FILE__)) . '/../config.php'; 

// Verifica se o usuário está logado
if (!isset($_SESSION['usuario_id'])) { 
    header("Location: ../senha.php"); 
    exit();
}
$id_usuario_logado = $_SESSION['usuario_id'];
$nome_usuario = isset($_SESSION['nome']) ? $_SESSION['nome'] : 'Usuário';


// --- Coleta filtros ---
$buscaNome = isset($_GET['nome']) ? trim($_GET['nome']) : '';
$buscaId = isset($_GET['id']) ? preg_replace('/[^0-9]/', '', $_GET['id']) : '';
$dataInicio = isset($_GET['data_inicio']) ? $_GET['data_inicio'] : '';
$dataFim = isset($_GET['data_fim']) ? $_GET['data_fim'] : '';

$pagina = isset($_GET['pagina']) ? max((int)$_GET['pagina'], 1) : 1;
$limite = 10;
$offset = ($pagina - 1) * $limite;

// --- LÓGICA DE ORDENAÇÃO ---
$colunas_permitidas = array(
    'id' => 'r.id',
    'data' => 'r.data_requisicao',
    'solicitante' => 'solicitante_nome',
    'departamento' => 'r.departamento'
);

$ordemInput = isset($_GET['ordem']) ? $_GET['ordem'] : 'data';
$direcaoInput = isset($_GET['direcao']) ? strtoupper($_GET['direcao']) : 'DESC';
$ordemSql = array_key_exists($ordemInput, $colunas_permitidas) ? $colunas_permitidas[$ordemInput] : 'r.data_requisicao';
$direcaoSql = ($direcaoInput === 'ASC') ? 'ASC' : 'DESC';

// Usando array() para compatibilidade com PHP 5.6
$params = array();
$sql_where = " WHERE r.status = 'Aberto' AND r.empresa = 'Engebag' ";

if (!empty($buscaNome)) {
    $sql_where .= " AND (r.solicitante LIKE :nome1 OR r.manutencao_nome LIKE :nome2)";
    $params[':nome1'] = "%$buscaNome%";
    $params[':nome2'] = "%$buscaNome%";
}

if (!empty($buscaId)) {
    $sql_where .= " AND r.id LIKE :id";
    $params[':id'] = "%$buscaId%"; 
}
if (!empty($dataInicio) && !empty($dataFim)) {
    $sql_where .= " AND r.data_requisicao BETWEEN :data_inicio AND :data_fim";
    $params[':data_inicio'] = $dataInicio . " 00:00:00";
    $params[':data_fim'] = $dataFim . " 23:59:59";
}

// --- Contagem Total ---
$sql_conta = "SELECT COUNT(DISTINCT r.id) FROM requisicao AS r " . $sql_where;
$stmt_conta = $pdo_mysql->prepare($sql_conta);
$stmt_conta->execute($params); 
$total_rows = $stmt_conta->fetchColumn();
$total_paginas = ceil($total_rows / $limite);

// --- Busca Paginada ---
// ALTERAÇÃO NO SQL: Adicionado GROUP_CONCAT para pegar as imagens
$sql_select = "
    SELECT DISTINCT
        r.id,
        r.data_requisicao,
        r.departamento,
        r.manutencao,
        r.manutencao_nome,
        CASE 
            WHEN r.manutencao = 1 THEN r.manutencao_nome 
            ELSE r.solicitante 
        END AS solicitante_nome,
        r.empresa,
        GROUP_CONCAT(DISTINCT ri.descricao_uso SEPARATOR ' | ') AS descricoes_uso,
GROUP_CONCAT(DISTINCT CASE WHEN ri.imagem IS NOT NULL AND ri.imagem != '' THEN CONCAT(ri.imagem, '||', ri.codigo_produto, '||', ri.nome_produto) ELSE NULL END SEPARATOR ';;') AS imagens_lista";

$sql_paginada = $sql_select . " 
    FROM requisicao AS r
    LEFT JOIN requisicao_itens AS ri ON r.id = ri.id_requisicao
    " . $sql_where . " 
    GROUP BY r.id 
    ORDER BY $ordemSql $direcaoSql 
    LIMIT $limite OFFSET $offset";

$stmt = $pdo_mysql->prepare($sql_paginada);
$stmt->execute($params);
$requisicoes = $stmt->fetchAll(PDO::FETCH_ASSOC);

function gerarLinkOrdenacao($colunaKey, $titulo, $ordemAtual, $direcaoAtual) {
    $novosParams = $_GET;
    if ($ordemAtual === $colunaKey) {
        $novaDirecao = ($direcaoAtual === 'DESC') ? 'ASC' : 'DESC';
        $icone = ($direcaoAtual === 'ASC') ? ' <i class="bi bi-caret-up-fill"></i>' : ' <i class="bi bi-caret-down-fill"></i>';
    } else {
        $novaDirecao = 'DESC';
        $icone = ' <i class="bi bi-arrow-down-up text-secondary" style="font-size:0.8em; opacity:0.5;"></i>';
    }
    $novosParams['ordem'] = $colunaKey;
    $novosParams['direcao'] = $novaDirecao;
    $novosParams['pagina'] = 1; 
    $url = '?' . http_build_query($novosParams);
    return '<a href="' . $url . '" class="text-white text-decoration-none d-block">' . $titulo . $icone . '</a>';
}
?>
<!DOCTYPE html>
<html lang="pt-BR">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Requisições em Aberto</title>
    <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css" rel="stylesheet">
    <link href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.3/font/bootstrap-icons.css" rel="stylesheet">
    <style>
        body {
            background: linear-gradient(135deg, rgba(40, 58, 160, 1), #09194eff);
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
        .form-label {
            font-weight: bold;
        }
        .btn-pdf {
            background-color: #dc3545;
            color: white;
        }
        .btn-pdf:hover {
            background-color: #b02a37;
        }
        .btn-foto {
            background-color: #0d6efd;
            color: white;
        }
        .btn-foto:hover {
            background-color: #0b5ed7;
        }
        .modal-body .text-dark {
            color: #212529 !important;
        }
        /* Estilo para imagens no modal */
        .img-galeria {
            max-width: 100%;
            height: auto;
            border-radius: 8px;
            border: 1px solid #ddd;
            margin-bottom: 15px;
            box-shadow: 0 4px 6px rgba(0,0,0,0.1);
        }
        th a:hover { text-decoration: underline !important; color: #ccc !important; }
    </style>

</head>
<body>
<nav class="navbar navbar-expand-lg navbar-dark bg-dark shadow">
    <div class="container-fluid">
        <a class="navbar-brand" href="home.php">Compras</a>
        <?= htmlspecialchars($nome_usuario) ?>
    </div>
</nav>
<div id="a" class="container-fluid">
    <h3 class="mb-4">Requisições em Aberto (Engebag)</h3>

    <?php if (isset($_GET['sucesso'])): ?>
        <div class="alert alert-success">Status alterado com sucesso!</div>
    <?php endif; ?>
    <?php if (isset($_GET['erro'])): ?>
        <div class="alert alert-danger"><?= htmlspecialchars($_GET['erro']) ?></div>
    <?php endif; ?>

    <form method="GET" class="row g-3 mb-4">
        <input type="hidden" name="ordem" value="<?= htmlspecialchars($ordemInput) ?>">
        <input type="hidden" name="direcao" value="<?= htmlspecialchars($direcaoInput) ?>">

        <div class="col-md-3">
            <label class="form-label">Nome (Solicitante/Manutenção)</label>
            <input type="text" name="nome" value="<?= htmlspecialchars($buscaNome) ?>" class="form-control">
        </div>
        <div class="col-md-2">
            <label class="form-label">ID</label>
            <input type="text" name="id" value="<?= htmlspecialchars($buscaId) ?>" class="form-control">
        </div>
        <div class="col-md-2">
            <label class="form-label">De</label>
            <input type="date" name="data_inicio" value="<?= htmlspecialchars($dataInicio) ?>" class="form-control">
        </div>
        <div class="col-md-2">
            <label class="form-label">Até</label>
            <input type="date" name="data_fim" value="<?= htmlspecialchars($dataFim) ?>" class="form-control">
        </div>
        <div class="col-md-3 text-end align-self-end">
            <a href="home.php" class="btn btn-secondary">Voltar</a>
            <button type="submit" class="btn btn-primary">Filtrar</button>
        </div>
    </form>

    <div class="table-responsive">
        <table class="table table-bordered table-hover align-middle">
            <thead class="table-dark">
                <tr>
                    <th><?= gerarLinkOrdenacao('id', 'ID', $ordemInput, $direcaoInput) ?></th>
                    <th><?= gerarLinkOrdenacao('data', 'Data', $ordemInput, $direcaoInput) ?></th>
                    <th><?= gerarLinkOrdenacao('solicitante', 'Solicitante', $ordemInput, $direcaoInput) ?></th>
                    <th><?= gerarLinkOrdenacao('departamento', 'Departamento', $ordemInput, $direcaoInput) ?></th>
                    <th>Descrição de Uso</th>
                    <th>Ações</th>
                </tr>
            </thead>
            <tbody>
            <?php if (empty($requisicoes)): ?>
                <tr>
                    <td colspan="6" class="text-center">Nenhuma requisição em aberto encontrada.</td>
                </tr>
            <?php else: ?>
                <?php foreach ($requisicoes as $req): ?>
                    <tr>
                        <td><?= preg_replace('/^[A-Za-z]+-/', '', $req['id']); ?></td>
                        <td><?= htmlspecialchars(date("d/m/Y H:i", strtotime($req['data_requisicao']))) ?></td>
                        <td>
                            <?= htmlspecialchars($req['solicitante_nome']) ?>
                        </td>
                        <td><?= htmlspecialchars($req['departamento']) ?></td>
                        <td><?= htmlspecialchars($req['descricoes_uso']) ?></td>
                        
                        <td class="d-flex flex-wrap gap-1"> 
                            <button type="button" class="btn btn-sm btn-warning btn-alterar-status" 
                                    data-bs-toggle="modal" 
                                    data-bs-target="#modalAlterarStatus"
                                    data-idreq="<?= htmlspecialchars($req['id']) ?>">
                                Situação
                            </button>
                            
                            <a href="../../gerar_pdf.php?id_req=<?= urlencode($req['id']) ?>" class="btn btn-sm btn-pdf" target="_blank"> 
                                <i class="bi bi-file-earmark-pdf-fill"></i> PDF
                            </a>

                          <?php 
// Verifica se existe alguma imagem na lista trazida do banco
if (!empty($req['imagens_lista'])): 
?>
    <button type="button" class="btn btn-sm btn-foto btn-ver-fotos"
            data-bs-toggle="modal"
            data-bs-target="#modalVisualizarFotos"
            data-idreq="<?= htmlspecialchars($req['id']) ?>"
            data-imagens="<?= htmlspecialchars($req['imagens_lista']) ?>">
        <i class="bi bi-camera-fill"></i> Foto
    </button>
<?php endif; ?>
                            </td>
                    </tr>
                <?php endforeach; ?>
            <?php endif; ?>
            </tbody>
        </table>
    </div>

    <?php
    $queryString = $_GET;
    unset($queryString['pagina']);
    $urlBase = '?' . http_build_query($queryString);
    ?>

    <nav>
        <ul class="pagination justify-content-center mt-3">
            <?php if ($pagina > 1): ?>
                <li class="page-item"><a class="page-link" href="<?= $urlBase ?>&pagina=1">&laquo;</a></li>
                <li class="page-item"><a class="page-link" href="<?= $urlBase ?>&pagina=<?= $pagina - 1 ?>">&lsaquo;</a></li>
            <?php else: ?>
                <li class="page-item disabled"><span class="page-link">&laquo;</span></li>
                <li class="page-item disabled"><span class="page-link">&lsaquo;</span></li>
            <?php endif; ?>

            <?php
            $limite_links = 5;
            $inicio = max(1, $pagina - (int)($limite_links / 2));
            $fim = min($total_paginas, $inicio + $limite_links - 1);
            $inicio = max(1, $fim - $limite_links + 1);

            for ($i = $inicio; $i <= $fim; $i++): 
            ?>
                <li class="page-item <?= $i == $pagina ? 'active' : '' ?>">
                    <a class="page-link" href="<?= $urlBase ?>&pagina=<?= $i ?>"><?= $i ?></a>
                </li>
            <?php endfor; ?>

            <?php if ($pagina < $total_paginas): ?>
                <li class="page-item"><a class="page-link" href="<?= $urlBase ?>&pagina=<?= $pagina + 1 ?>">&rsaquo;</a></li>
                <li class="page-item"><a class="page-link" href="<?= $urlBase ?>&pagina=<?= $total_paginas ?>">&raquo;</a></li>
            <?php else: ?>
                <li class="page-item disabled"><span class="page-link">&rsaquo;</span></li>
                <li class="page-item disabled"><span class="page-link">&raquo;</span></li>
            <?php endif; ?>
        </ul>
    </nav>
</div>

<div class="modal fade" id="modalAlterarStatus" tabindex="-1" aria-labelledby="modalLabel" aria-hidden="true">
  <div class="modal-dialog modal-dialog-centered">
    <div class="modal-content">
      <div class="modal-header">
        <h5 class="modal-title text-dark" id="modalLabel">Alterar Situação</h5>
        <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
      </div>
      <form action="atualizar_status.php" method="POST" id="formAlterarStatus">
        <div class="modal-body text-dark">
          <p>Você está alterando a situação da Requisição <strong id="modal_req_id_display"></strong>.</p>
          <input type="hidden" name="id_requisicao" id="modal_id_requisicao">
          <div class="mb-3">
            <label for="select_novo_status" class="form-label">Nova Situação:*</label>
            <select class="form-select" name="novo_status" id="select_novo_status" required>
              <option value="" selected disabled>Selecione...</option>
              <option value="Comprado">Comprado</option>
              <option value="Cancelado">Cancelado</option>
              <option value="Concluido">Concluído</option>
              <option value="Rascunho">Retornar para Rascunho</option>
            </select>
          </div>
          <div class="mb-3" id="campo_data_previsao" style="display:none;">
            <label for="input_data_previsao" class="form-label">Data de Previsão de Entrega:*</label>
            <input type="date" class="form-control" name="data_previsao" id="input_data_previsao">
          </div>
          <div class="mb-3" id="campo_data_aprovacao" style="display:none;">
            <label for="input_data_aprovacao" class="form-label">Data de Aprovação:*</label>
            <input type="date" class="form-control" name="data_aprovacao" id="input_data_aprovacao">
          </div>
          <div class="mb-3" id="campo_ocorrencia" style="display:none;">
            <label for="input_ocorrencia" class="form-label">Motivo (Ocorrência):*</label>
            <textarea class="form-control" name="ocorrencia" id="input_ocorrencia" rows="3"></textarea>
          </div>
        </div>
        <div class="modal-footer">
          <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Fechar</button>
          <button type="submit" class="btn btn-primary">Salvar Alterações</button>
        </div>
      </form>
    </div>
  </div>
</div>

<div class="modal fade" id="modalVisualizarFotos" tabindex="-1" aria-hidden="true">
  <div class="modal-dialog modal-lg modal-dialog-centered modal-dialog-scrollable">
    <div class="modal-content">
      <div class="modal-header">
        <h5 class="modal-title text-dark">
            <i class="bi bi-images me-2"></i>Imagens da Requisição <strong id="modal_fotos_req_id"></strong>
        </h5>
        <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
      </div>
      <div class="modal-body bg-light text-center" id="container_fotos_modal">
         </div>
      <div class="modal-footer">
        <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Fechar</button>
      </div>
    </div>
  </div>
</div>

<script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/js/bootstrap.bundle.min.js"></script>

<script>
document.addEventListener('DOMContentLoaded', function () {
    // --- LÓGICA MODAL STATUS (MANTIDA) ---
    var modalStatus = document.getElementById('modalAlterarStatus');
    var selectStatus = document.getElementById('select_novo_status');
    var campoData = document.getElementById('campo_data_previsao');
    var inputData = document.getElementById('input_data_previsao');
    var campoAprovacao = document.getElementById('campo_data_aprovacao');
    var inputAprovacao = document.getElementById('input_data_aprovacao');
    var campoOcorrencia = document.getElementById('campo_ocorrencia');
    var inputOcorrencia = document.getElementById('input_ocorrencia');
    var formStatus = document.getElementById('formAlterarStatus');

    selectStatus.addEventListener('change', function () {
        var status = this.value;
        campoData.style.display = 'none';
        inputData.required = false;
        campoAprovacao.style.display = 'none';
        inputAprovacao.required = false;
        campoOcorrencia.style.display = 'none';
        inputOcorrencia.required = false;

        if (status === 'Comprado') {
            campoData.style.display = 'block';
            inputData.required = true;
            campoAprovacao.style.display = 'block';
            inputAprovacao.required = true;
        } else if (status === 'Cancelado') {
            campoOcorrencia.style.display = 'block';
            inputOcorrencia.required = true;
        } 
    });

    modalStatus.addEventListener('show.bs.modal', function (event) {
        var button = event.relatedTarget;
        var idReq = button.getAttribute('data-idreq');
        document.getElementById('modal_id_requisicao').value = idReq;
        document.getElementById('modal_req_id_display').textContent = idReq;
        formStatus.reset();
        campoData.style.display = 'none';
        inputData.required = false;
        campoAprovacao.style.display = 'none';
        inputAprovacao.required = false;
        campoOcorrencia.style.display = 'none';
        inputOcorrencia.required = false;
    });

    formStatus.addEventListener('submit', function(event) {
        var status = selectStatus.value;
        if (status === 'Comprado') {
            if (inputData.value === '' || inputAprovacao.value === '') {
                alert('Por favor, preencha as datas obrigatórias.');
                event.preventDefault();
                return;
            }
        } else if (status === 'Cancelado' && inputOcorrencia.value.trim() === '') {
            alert('Por favor, informe o Motivo (Ocorrência).');
            event.preventDefault();
            return;
        }
    });

    // --- NOVA LÓGICA: MODAL DE FOTOS ---
    var modalFotos = document.getElementById('modalVisualizarFotos');
    
    modalFotos.addEventListener('show.bs.modal', function (event) {
        var button = event.relatedTarget;
        var idReq = button.getAttribute('data-idreq');
        var imagensString = button.getAttribute('data-imagens');
        
        // Atualiza título
        document.getElementById('modal_fotos_req_id').textContent = idReq;
        
        var container = document.getElementById('container_fotos_modal');
        container.innerHTML = ''; // Limpa conteúdo anterior

      if (imagensString) {
            // Separa os itens pelo separador de itens ';;'
            var listaItens = imagensString.split(';;');
            
            listaItens.forEach(function(dadosItem) {
                if(dadosItem.trim() !== '') {
                    // Separa: [0]Caminho, [1]Código, [2]Nome
                    var partes = dadosItem.split('||');
                    
                    var imgSrc = partes[0];
                    var codProduto = partes[1] || '---';
                    var nomeProduto = partes[2] || 'Item sem nome';

                    // Cria container para o item
                    var divItem = document.createElement('div');
                    divItem.className = 'mb-4 border-bottom pb-3';

                    // 1. Cria o Título (CÓDIGO - NOME)
                    var titulo = document.createElement('h6');
                    titulo.className = 'fw-bold text-dark mb-2';
                    // Aqui definimos o formato: CÓDIGO - NOME
                    titulo.innerHTML = '<span class="text-primary">' + codProduto + '</span> - ' + nomeProduto;
                    
                    // 2. Cria elemento de imagem
                    var img = document.createElement('img');
                    
                    // Ajuste de caminho relativo (conforme lógica anterior)
                    img.src = '../../' + imgSrc.trim(); 
                    img.className = 'img-galeria img-fluid';
                    img.alt = nomeProduto;
                    img.style.maxHeight = '400px'; 
                    
                    // Link para ampliar
                    var link = document.createElement('a');
                    link.href = '../../' + imgSrc.trim();
                    link.target = '_blank';
                    link.title = 'Clique para ampliar';
                    link.appendChild(img);

                    // Adiciona título e imagem ao container
                    divItem.appendChild(titulo);
                    divItem.appendChild(link);

                    // Adiciona ao modal
                    container.appendChild(divItem);
                }
            });
        } else {
            container.innerHTML = '<p class="text-muted">Nenhuma imagem encontrada.</p>';
        }
    });
});
</script>

</body>
</html>