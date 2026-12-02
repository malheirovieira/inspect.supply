<?php
session_start();

// Caminho do Include (Compatibilidade PHP 5.6)
include dirname(dirname(__FILE__)) . '/../config.php'; 

// Verifica se o usuário está logado
if (!isset($_SESSION['usuario_id'])) { 
    header("Location: ../senha.php"); 
    exit();
}
$id_usuario_logado = $_SESSION['usuario_id'];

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
    'departamento' => 'r.departamento',
    'status' => 'r.status'
);

$ordemInput = isset($_GET['ordem']) ? $_GET['ordem'] : '';
$direcaoInput = isset($_GET['direcao']) ? strtoupper($_GET['direcao']) : 'DESC';

if (array_key_exists($ordemInput, $colunas_permitidas)) {
    $orderBy = $colunas_permitidas[$ordemInput] . " " . (($direcaoInput === 'ASC') ? 'ASC' : 'DESC');
} else {
    // Ordenação Padrão: Prioridade Status (Parcial, depois Comprado) e depois Data DESC
    $orderBy = "FIELD(r.status, 'Parcial', 'Comprado'), r.data_requisicao DESC";
}

// --- Função Helper para links ---
function gerarLinkOrdenacao($colunaKey, $titulo, $ordemAtual, $direcaoAtual) {
    $novosParams = $_GET;
    unset($novosParams['pagina']); 
    
    if ($ordemAtual === $colunaKey) {
        $novaDirecao = ($direcaoAtual === 'DESC') ? 'ASC' : 'DESC';
        $icone = ($direcaoAtual === 'ASC') ? ' <i class="bi bi-caret-up-fill"></i>' : ' <i class="bi bi-caret-down-fill"></i>';
    } else {
        $novaDirecao = 'DESC'; 
        $icone = ' <i class="bi bi-arrow-down-up text-secondary" style="font-size:0.8em; opacity:0.5;"></i>';
    }

    $novosParams['ordem'] = $colunaKey;
    $novosParams['direcao'] = $novaDirecao;
    
    $url = '?' . http_build_query($novosParams);
    return '<a href="' . $url . '" class="text-white text-decoration-none d-block">' . $titulo . $icone . '</a>';
}

$params = array();

// Filtra por 'Comprado' E 'Parcial'
$sql_where = " WHERE r.status IN ('Comprado', 'Parcial') AND r.empresa = 'Engebag' ";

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

// --- Contagem Total para Paginação ---
$sql_conta = "SELECT COUNT(DISTINCT r.id) FROM requisicao AS r " . $sql_where;
$stmt_conta = $pdo_mysql->prepare($sql_conta);
$stmt_conta->execute($params); 
$total_rows = $stmt_conta->fetchColumn();
$total_paginas = ceil($total_rows / $limite);

// --- Busca Paginada ---
$sql_select = "
    SELECT DISTINCT
        r.id,
        r.data_requisicao,
        r.departamento,
        r.manutencao,
        r.manutencao_nome,
        r.status, 
        CASE 
            WHEN r.manutencao = 1 THEN r.manutencao_nome 
            ELSE r.solicitante 
        END AS solicitante_nome,
        r.empresa,
        r.data_previsao
";

$sql_paginada = $sql_select . " 
    FROM requisicao AS r
    LEFT JOIN requisicao_itens AS ri ON r.id = ri.id_requisicao
    " . $sql_where . " 
    GROUP BY r.id 
    ORDER BY $orderBy 
    LIMIT $limite OFFSET $offset";

$stmt = $pdo_mysql->prepare($sql_paginada);
$stmt->execute($params);
$requisicoes = $stmt->fetchAll(PDO::FETCH_ASSOC);

?>
<!DOCTYPE html>
<html lang="pt-BR">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Recebimento de Compras</title>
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
        .form-label { font-weight: bold; }
        .btn-pdf { background-color: #dc3545; color: white; }
        .btn-pdf:hover { background-color: #b02a37; color: white; }
        .modal-body .text-dark { color: #212529 !important; }
        .input-qtd { width: 100px; text-align: center; }
        .table-itens th, .table-itens td { vertical-align: middle; }
        
        /* CSS Link Cabeçalho */
        th a:hover { text-decoration: underline !important; color: #ccc !important; }

        /* --- CORREÇÃO DE ROLAGEM NO MODAL --- */
        #modalRecebimento .table-responsive {
            max-height: 60vh; 
            overflow-y: auto;
            border: 1px solid #dee2e6;
            box-shadow: inset 0 0 10px rgba(0,0,0,0.05);
        }
        #modalRecebimento thead th {
            position: sticky;
            top: 0;
            background-color: #e9ecef; 
            z-index: 5;
            box-shadow: 0 2px 2px -1px rgba(0,0,0,0.1);
        }
    </style>
</head>
<body>
<nav class="navbar navbar-expand-lg navbar-dark bg-dark shadow">
    <div class="container-fluid">
        <a class="navbar-brand" href="home.php">Central de Recebimento</a>
    </div>
</nav>

<div id="a" class="container-fluid">
    <h3 class="mb-4">Requisições Compradas (Engebag)</h3>

    <?php if (isset($_GET['sucesso'])): ?>
        <div class="alert alert-success alert-dismissible fade show" role="alert">
            <i class="bi bi-check-circle-fill"></i> <?= htmlspecialchars($_GET['sucesso']) ?>
            <button type="button" class="btn-close" data-bs-dismiss="alert" aria-label="Close"></button>
        </div>
    <?php endif; ?>
    <?php if (isset($_GET['erro'])): ?>
        <div class="alert alert-danger alert-dismissible fade show" role="alert">
            <i class="bi bi-exclamation-triangle-fill"></i> <?= htmlspecialchars($_GET['erro']) ?>
            <button type="button" class="btn-close" data-bs-dismiss="alert" aria-label="Close"></button>
        </div>
    <?php endif; ?>

    <form method="GET" class="row g-3 mb-4">
         <input type="hidden" name="ordem" value="<?= htmlspecialchars($ordemInput) ?>">
        <input type="hidden" name="direcao" value="<?= htmlspecialchars($direcaoInput) ?>">

        <div class="col-md-3">
            <label class="form-label">Nome</label>
            <input type="text" name="nome" value="<?= htmlspecialchars($buscaNome) ?>" class="form-control" placeholder="Solicitante ou Manutenção">
        </div>
        <div class="col-md-2">
            <label class="form-label">ID Req.</label>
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
                    <th><?= gerarLinkOrdenacao('data', 'Data Req.', $ordemInput, $direcaoInput) ?></th>
                    <th><?= gerarLinkOrdenacao('solicitante', 'Solicitante', $ordemInput, $direcaoInput) ?></th>
                    <th><?= gerarLinkOrdenacao('departamento', 'Departamento', $ordemInput, $direcaoInput) ?></th>
                    <th><?= gerarLinkOrdenacao('status', 'Status', $ordemInput, $direcaoInput) ?></th>
                    <th>Ações</th>
                </tr>
            </thead>
            <tbody>
            <?php if (empty($requisicoes)): ?>
                <tr><td colspan="6" class="text-center">Nenhuma requisição aguardando recebimento.</td></tr>
            <?php else: ?>
                <?php foreach ($requisicoes as $req): ?>
                    <?php $isParcial = ($req['status'] == 'Parcial'); ?>
                    <tr class="<?= $isParcial ? 'table-warning' : '' ?>">
                        <td><strong><?= preg_replace('/^[A-Za-z]+-/', '', $req['id']); ?></strong></td>
                        <td><?= htmlspecialchars(date("d/m/Y", strtotime($req['data_requisicao']))) ?></td>
                        <td>
                            <?= htmlspecialchars($req['solicitante_nome']) ?>
                            <?php if ($req['manutencao'] == 1): ?> <i class="bi bi-tools ms-1" title="Manutenção"></i> <?php endif; ?>
                        </td>
                        <td><?= htmlspecialchars($req['departamento']) ?></td>
                        <td>
                            <?php if($isParcial): ?>
                                <span class="badge bg-warning text-dark">Parcial</span>
                            <?php else: ?>
                                <span class="badge bg-info text-dark">Comprado</span>
                            <?php endif; ?>
                            <small class="text-muted">Prev: <?= !empty($req['data_previsao']) ? date("d/m/Y", strtotime($req['data_previsao'])) : 'N/A' ?></small>
                        </td>
                        <td class="d-flex gap-1 flex-wrap">
                            <button type="button" class="btn btn-sm btn-success btn-recebimento" 
                                    data-bs-toggle="modal" 
                                    data-bs-target="#modalRecebimento"
                                    data-idreq="<?= htmlspecialchars($req['id']) ?>"
                                    title="Dar entrada nos itens">
                                <i class="bi bi-box-seam-fill"></i> Acusar Recebimento
                            </button>

                             <a href="../../gerar_pdf.php?id_req=<?= urlencode($req['id']) ?>" class="btn btn-sm btn-pdf" target="_blank" title="Ver PDF">
                                📄 PDF
                            </a>
                            <button type="button" class="btn btn-sm btn-info btn-historico" 
                                    data-bs-toggle="modal" 
                                    data-bs-target="#modalHistorico"
                                    data-idreq="<?= htmlspecialchars($req['id']) ?>"
                                    title="Ver Histórico e Detalhes">
                                Histórico
                            </button>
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
                <li class="page-item <?= $i == $pagina ? 'active' : '' ?>"><a class="page-link" href="<?= $urlBase ?>&pagina=<?= $i ?>"><?= $i ?></a></li>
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

<div class="modal fade" id="modalHistorico" tabindex="-1" aria-hidden="true">
    <div class="modal-dialog modal-lg modal-dialog-centered modal-dialog-scrollable">
    <div class="modal-content">
      <div class="modal-header">
        <h5 class="modal-title text-dark" id="modalHistoricoLabel">Histórico</h5>
        <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
      </div>
      <div class="modal-body" id="historico-conteudo">
        <p class="text-dark">Carregando...</p>
      </div>
      <div class="modal-footer d-flex justify-content-between">
        <a href="#" id="btnVerDetalhesItens" class="btn btn-primary">
            <i class="bi bi-list-check"></i> Ver Itens Recebidos
        </a>
        <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Fechar</button>
      </div>
    </div>
  </div>
</div>

<div class="modal fade" id="modalRecebimento" tabindex="-1" aria-hidden="true">
  <div class="modal-dialog modal-xl modal-dialog-centered modal-dialog-scrollable">
    <div class="modal-content">
      <div class="modal-header bg-success text-white">
        <h5 class="modal-title">Acusar Recebimento: <span id="span_id_req_recebimento"></span></h5>
        <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal"></button>
      </div>
      
      <form action="processar_recebimento.php" method="POST" id="formRecebimento" class="d-flex flex-column" style="overflow: hidden;">
          <div class="modal-body text-dark">
            <input type="hidden" name="id_requisicao" id="input_id_req_recebimento">
            
            <div class="alert alert-secondary">
                <i class="bi bi-info-circle"></i> Insira a quantidade <strong>TOTAL recebida até o momento</strong>.<br>
                Caso a quantidade seja total, você poderá selecionar a data de chegada do item.
            </div>

            <div class="table-responsive">
                <table class="table table-striped table-bordered table-itens mb-0">
                    <thead>
                        <tr>
                            <th>Produto</th>
                            <th class="text-center" style="width: 120px;">Unidade</th>
                            <th class="text-center" style="width: 120px;">Qtd Solicitada</th>
                            <th class="text-center" style="width: 150px;">Qtd Recebida</th>
                            <th class="text-center" style="width: 160px;">Data Chegada</th>
                        </tr>
                    </thead>
                    <tbody id="lista-itens-recebimento">
                        </tbody>
                </table>
            </div>

          </div>
          <div class="modal-footer bg-light d-flex justify-content-between">
            <button type="button" class="btn btn-outline-primary" id="btnReceberTudo">
                <i class="bi bi-check-all"></i> Preencher Tudo (Recebimento Total)
            </button>
            
            <div>
                <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancelar</button>
                <button type="submit" class="btn btn-success fw-bold">Salvar Recebimento</button>
            </div>
          </div>
      </form>
    </div>
  </div>
</div>

<script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/js/bootstrap.bundle.min.js"></script>
<script>
document.addEventListener('DOMContentLoaded', function () {
    
    // --- LÓGICA DO MODAL HISTÓRICO ---
    var modalHistorico = document.getElementById('modalHistorico');
    var modalBodyHistorico = document.getElementById('historico-conteudo');
    var modalTitleHistorico = document.getElementById('modalHistoricoLabel');
    var btnDetalhes = document.getElementById('btnVerDetalhesItens');

    modalHistorico.addEventListener('show.bs.modal', function (event) {
        var button = event.relatedTarget;
        var idReq = button.getAttribute('data-idreq');
        
        btnDetalhes.href = 'detalhes_requisicao.php?id_req=' + encodeURIComponent(idReq);

        modalTitleHistorico.textContent = 'Histórico da Requisição: ' + idReq;
        modalBodyHistorico.innerHTML = '<div class="text-center mt-3"><div class="spinner-border text-primary" role="status"></div><p>Carregando...</p></div>';
        
        fetch('buscar_historico.php?id_req=' + encodeURIComponent(idReq))
            .then(function(r) { return r.json(); })
            .then(function(data) {
                var html = '';
                if (data.success && data.historico.length > 0) {
                    html = '<ul class="list-group">';
                    data.historico.forEach(function(item) {
                        html += '<li class="list-group-item">';
                        html += '<div class="d-flex justify-content-between fw-bold"><span>' + item.nome_usuario + '</span><small class="text-muted">' + item.data_registro_formatada + '</small></div>';
                        if (item.ocorrencia) html += '<div>' + item.ocorrencia + '</div>';
                        if (item.data_previsao_nova_formatada) html += '<div class="text-primary small">Previsão alterada: ' + item.data_previsao_nova_formatada + '</div>';
                        html += '</li>';
                    });
                    html += '</ul>';
                } else if (data.success) { 
                    html = '<p>Nenhum histórico encontrado.</p>'; 
                } else {
                    html = '<p class="text-danger">Erro: ' + data.message + '</p>';
                }
                modalBodyHistorico.innerHTML = html;
            })
            .catch(function(e) { 
                modalBodyHistorico.innerHTML = '<p class="text-danger">Erro ao carregar histórico.</p>'; 
            });
    });

    // --- LÓGICA DO MODAL DE RECEBIMENTO ---
    var modalRecebimento = document.getElementById('modalRecebimento');
    var listaItens = document.getElementById('lista-itens-recebimento');
    var spanIdReq = document.getElementById('span_id_req_recebimento');
    var inputIdReq = document.getElementById('input_id_req_recebimento');
    var btnReceberTudo = document.getElementById('btnReceberTudo');

    // Data de hoje no formato YYYY-MM-DD para default dos inputs
    var dataHoje = new Date().toISOString().split('T')[0];

    modalRecebimento.addEventListener('show.bs.modal', function (event) {
        var button = event.relatedTarget;
        var idReq = button.getAttribute('data-idreq');
        
        spanIdReq.textContent = idReq;
        inputIdReq.value = idReq;
        listaItens.innerHTML = '<tr><td colspan="5" class="text-center p-3"><div class="spinner-border text-success"></div><br>Carregando itens...</td></tr>';

        fetch('buscar_itens_requisicao.php?id_req=' + encodeURIComponent(idReq))
            .then(function(response) {
                if (!response.ok) throw new Error('Erro na rede');
                return response.json();
            })
            .then(function(data) {
                listaItens.innerHTML = '';
                if (data.success && data.itens.length > 0) {
                    data.itens.forEach(function(item) {
                        var qtdSolicitada = parseFloat(item.quantidade);
                        var qtdJaRecebida = parseFloat(item.quantidade_recebida) || 0;
                        
                        var tr = document.createElement('tr');
                        
                        // Criação das Células
                        var tdProd = '<td>' + item.nome_produto + '</td>';
                        var tdUnid = '<td class="text-center">' + item.unidade_medida + '</td>';
                        var tdSol = '<td class="text-center fw-bold">' + qtdSolicitada + '</td>';
                        
                        // Input de Quantidade
                        var tdInput = document.createElement('td');
                        tdInput.className = "text-center";
                        var inputQtd = document.createElement('input');
                        inputQtd.type = 'number';
                        inputQtd.step = 'any';
                        inputQtd.min = '0';
                        inputQtd.max = '9999999';
                        inputQtd.name = 'itens[' + item.id + ']';
                        inputQtd.className = 'form-control input-qtd mx-auto';
                        inputQtd.value = qtdJaRecebida;
                        inputQtd.dataset.max = qtdSolicitada;
                        tdInput.appendChild(inputQtd);

                        // NOVA COLUNA: Input de Data
                        var tdData = document.createElement('td');
                        tdData.className = "text-center";
                        var inputData = document.createElement('input');
                        inputData.type = 'date';
                        inputData.name = 'datas[' + item.id + ']';
                        inputData.className = 'form-control input-data';
                        
                        // --- CORREÇÃO AQUI ---
                        // Verifica se o item já tem data registrada (diferente de '0000-00-00')
                        // Se tiver, usa ela. Se não, usa a data de hoje.
                        if (item.data_item && item.data_item !== '0000-00-00') {
                            inputData.value = item.data_item;
                        } else {
                            inputData.value = dataHoje;
                        }
                        // ---------------------

                        // Se já estiver 100%, mostra, senão oculta
                        if (qtdJaRecebida >= qtdSolicitada) {
                            inputData.style.display = 'block';
                        } else {
                            inputData.style.display = 'none';
                        }
                        tdData.appendChild(inputData);

                        // Evento para mostrar/ocultar data
                        inputQtd.addEventListener('input', function() {
                            var val = parseFloat(this.value);
                            var max = parseFloat(this.dataset.max);
                            if (!isNaN(val) && val >= max) {
                                inputData.style.display = 'block';
                            } else {
                                inputData.style.display = 'none';
                            }
                        });

                        tr.innerHTML = tdProd + tdUnid + tdSol;
                        tr.appendChild(tdInput);
                        tr.appendChild(tdData);
                        
                        listaItens.appendChild(tr);
                    });
                } else {
                    listaItens.innerHTML = '<tr><td colspan="5" class="text-danger text-center">Erro ao buscar itens ou lista vazia.</td></tr>';
                }
            })
            .catch(function(error) {
                listaItens.innerHTML = '<tr><td colspan="5" class="text-danger text-center">Erro: ' + error.message + '</td></tr>';
            });
    });

    // Botão Preencher Tudo
    btnReceberTudo.addEventListener('click', function() {
        var inputsQtd = listaItens.querySelectorAll('.input-qtd');
        // Ao clicar em preencher tudo, precisamos disparar o evento input para mostrar a data
        var event = new Event('input', {
            bubbles: true,
            cancelable: true,
        });

        for (var i = 0; i < inputsQtd.length; i++) {
            var input = inputsQtd[i];
            var maxVal = input.dataset.max;
            if (maxVal) {
                input.value = maxVal;
                input.dispatchEvent(event); // Dispara o evento para mostrar o campo de data
            }
        }
    });

    document.getElementById('formRecebimento').addEventListener('submit', function(e) {
        if(!confirm('Confirma as quantidades e datas recebidas?')) {
            e.preventDefault();
        }
    });
});
</script>
</body>
</html>