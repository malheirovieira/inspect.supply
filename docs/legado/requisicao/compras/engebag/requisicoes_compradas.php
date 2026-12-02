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

// --- LÓGICA DE ORDENAÇÃO (NOVO) ---
// Define as colunas permitidas e seus equivalentes no SQL
$colunas_permitidas = array(
    'id' => 'r.id',
    'data' => 'r.data_requisicao',
    'solicitante' => 'solicitante_nome', // Alias definido na query
    'departamento' => 'r.departamento',
    'previsao' => 'r.data_previsao'
);

// Captura os parâmetros da URL ou define padrão
$ordemInput = isset($_GET['ordem']) ? $_GET['ordem'] : 'data';
$direcaoInput = isset($_GET['direcao']) ? strtoupper($_GET['direcao']) : 'DESC';

// Validação de segurança (Whitelist)
// Se a coluna não existir no array, usa padrão 'r.data_requisicao'
$ordemSql = array_key_exists($ordemInput, $colunas_permitidas) ? $colunas_permitidas[$ordemInput] : 'r.data_requisicao';

// Validação da direção
$direcaoSql = ($direcaoInput === 'ASC') ? 'ASC' : 'DESC';
// -----------------------------------

// Usando array() para compatibilidade com PHP 5.6
$params = array();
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

$sql_conta = "SELECT COUNT(DISTINCT r.id) FROM requisicao AS r " . $sql_where;
$stmt_conta = $pdo_mysql->prepare($sql_conta);
$stmt_conta->execute($params); 
$total_rows = $stmt_conta->fetchColumn();
$total_paginas = ceil($total_rows / $limite);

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
        r.status,
        r.empresa,
        r.data_previsao,
        GROUP_CONCAT(DISTINCT ri.descricao_uso SEPARATOR ' | ') AS descricoes_uso
";

// Query atualizada com a ordenação dinâmica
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

// --- FUNÇÃO HELPER PARA GERAR LINKS (NOVO) ---
function gerarLinkOrdenacao($colunaKey, $titulo, $ordemAtual, $direcaoAtual) {
    // Clona os parâmetros GET atuais para não perder filtros de busca
    $novosParams = $_GET;
    
    // Define a nova direção: Se clicou na mesma coluna, inverte. Se é coluna nova, padrão DESC.
    if ($ordemAtual === $colunaKey) {
        $novaDirecao = ($direcaoAtual === 'DESC') ? 'ASC' : 'DESC';
        $icone = ($direcaoAtual === 'ASC') ? ' <i class="bi bi-caret-up-fill"></i>' : ' <i class="bi bi-caret-down-fill"></i>';
    } else {
        $novaDirecao = 'DESC'; // Padrão ao mudar de coluna
        $icone = ' <i class="bi bi-arrow-down-up text-secondary" style="font-size:0.8em; opacity:0.5;"></i>';
    }

    $novosParams['ordem'] = $colunaKey;
    $novosParams['direcao'] = $novaDirecao;
    $novosParams['pagina'] = 1; // Volta para página 1 ao reordenar
    
    $url = '?' . http_build_query($novosParams);
    
    return '<a href="' . $url . '" class="text-white text-decoration-none d-block">' . $titulo . $icone . '</a>';
}
?>
<!DOCTYPE html>
<html lang="pt-BR">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Requisições Compradas</title>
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
        }
        .form-label { font-weight: bold; }
        .btn-pdf { background-color: #dc3545; color: white; }
        .btn-pdf:hover { background-color: #b02a37; }
        .modal-body .text-dark { color: #212529 !important; }
        .modal-body .text-danger { color: #dc3545 !important; }
        .badge-parcial {
            background-color: #ffc107; color: #000; font-size: 0.75em; font-weight: bold;
            padding: 4px 8px; border-radius: 4px; border: 1px solid #d39e00;
            display: inline-block; margin-top: 5px; animation: pulse-yellow 2s infinite;
        }
        @keyframes pulse-yellow {
            0% { box-shadow: 0 0 0 0 rgba(255, 193, 7, 0.7); }
            70% { box-shadow: 0 0 0 6px rgba(255, 193, 7, 0); }
            100% { box-shadow: 0 0 0 0 rgba(255, 193, 7, 0); }
        }
        /* Estilo extra para o cabeçalho ordenável */
        th a:hover { text-decoration: underline !important; color: #ccc !important; }
    </style>
</head>
<body>
<nav class="navbar navbar-expand-lg navbar-dark bg-dark shadow">
    <div class="container-fluid">
        <a class="navbar-brand" href="home.php"> Compras</a>
        <?= htmlspecialchars($nome_usuario) ?>
    </div>
</nav>
<div id="a" class="container-fluid">
    <h3 class="mb-4">Requisições Compradas (Engebag)</h3>

    <?php if (isset($_GET['sucesso'])): ?>
        <div class="alert alert-success"><?= htmlspecialchars($_GET['sucesso']) ?></div>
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
                    <th><?= gerarLinkOrdenacao('data', 'Data Req.', $ordemInput, $direcaoInput) ?></th>
                    <th><?= gerarLinkOrdenacao('solicitante', 'Solicitante', $ordemInput, $direcaoInput) ?></th>
                    <th><?= gerarLinkOrdenacao('departamento', 'Departamento', $ordemInput, $direcaoInput) ?></th>
                    <th><?= gerarLinkOrdenacao('previsao', 'Data Previsão', $ordemInput, $direcaoInput) ?></th>
                    <th>Ações</th>
                </tr>
            </thead>
            <tbody>
            <?php if (empty($requisicoes)): ?>
                <tr>
                    <td colspan="6" class="text-center">Nenhuma requisição encontrada.</td>
                </tr>
            <?php else: ?>
                <?php foreach ($requisicoes as $req): ?>
                    <?php $isParcial = ($req['status'] == 'Parcial'); ?>
                    <tr class="<?= $isParcial ? 'table-warning' : '' ?>">
                        <td>
                            <strong><?= preg_replace('/^[A-Za-z]+-/', '', $req['id']); ?></strong>
                        </td>
                        <td><?= htmlspecialchars(date("d/m/Y H:i", strtotime($req['data_requisicao']))) ?></td>
                        <td>
                            <?= htmlspecialchars($req['solicitante_nome']) ?>
                        </td>
                        <td><?= htmlspecialchars($req['departamento']) ?></td>
                        <td class="<?= ($isParcial && empty($req['data_previsao'])) ? 'text-danger fw-bold' : '' ?>">
                            <?php if (!empty($req['data_previsao'])): ?>
                                <?= htmlspecialchars(date("d/m/Y", strtotime($req['data_previsao']))) ?>
                                <?php if ($isParcial): ?>
                                    <small class="text-muted" style="font-size:0.8em;"> (Recebido Parcialmente)</small>
                                <?php endif; ?>
                            <?php else: ?>
                                N/A
                            <?php endif; ?>
                        </td>
                        <td class="d-flex gap-1 flex-wrap">
                            <button type="button" class="btn btn-sm btn-warning btn-alterar-status" 
                                    data-bs-toggle="modal" 
                                    data-bs-target="#modalAlterarComprada"
                                    data-idreq="<?= htmlspecialchars($req['id']) ?>">
                                Ações
                            </button>
                       
                            <a href="../../gerar_pdf.php?id_req=<?= urlencode($req['id']) ?>" class="btn btn-sm btn-pdf" target="_blank"> 📄 PDF</a>
                                     <button type="button" class="btn btn-sm btn-info btn-historico" 
                                    data-bs-toggle="modal" 
                                    data-bs-target="#modalHistorico"
                                    data-idreq="<?= htmlspecialchars($req['id']) ?>">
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
            <?php for ($i = 1; $i <= $total_paginas; $i++): ?>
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

<div class="modal fade" id="modalAlterarComprada" tabindex="-1" aria-labelledby="modalLabel" aria-hidden="true">
    <div class="modal-dialog modal-dialog-centered">
    <div class="modal-content">
      <div class="modal-header">
        <h5 class="modal-title text-dark" id="modalLabel">Ações da Requisição Comprada</h5>
        <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
      </div>
      <form action="atualizar_compradas.php" method="POST" id="formAlterarComprada">
        <div class="modal-body text-dark">
          <p>Requisição: <strong id="modal_req_id_display"></strong>.</p>
          <input type="hidden" name="id_requisicao" id="modal_id_requisicao">
          <div class="mb-3">
            <label for="select_acao" class="form-label">Ação Desejada:*</label>
            <select class="form-select" name="acao" id="select_acao" required>
              <option value="" selected disabled>Selecione...</option>
              <option value="alterar_previsao">Alterar Data de Previsão</option>
              <option value="reabrir">Reabrir Requisição (Voltar para Aberto)</option>
            </select>
          </div>
          <div class="mb-3" id="bloco_alterar_previsao" style="display:none;">
            <label for="input_data_previsao" class="form-label">Nova Data de Previsão:*</label>
            <input type="date" class="form-control" name="data_previsao" id="input_data_previsao">
            <label for="input_ocorrencia_data" class="form-label mt-2">Motivo da Alteração:*</label>
            <textarea class="form-control" name="ocorrencia_data" id="input_ocorrencia_data" rows="3"></textarea>
          </div>
          <div class="mb-3" id="bloco_reabrir" style="display:none;">
            <label for="input_ocorrencia_reabrir" class="form-label">Motivo para Reabrir:*</label>
            <textarea class="form-control" name="ocorrencia_reabrir" id="input_ocorrencia_reabrir" rows="3"></textarea>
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

<div class="modal fade" id="modalHistorico" tabindex="-1" aria-labelledby="modalHistoricoLabel" aria-hidden="true">
  <div class="modal-dialog modal-lg modal-dialog-centered modal-dialog-scrollable">
    <div class="modal-content">
      <div class="modal-header">
        <h5 class="modal-title text-dark" id="modalHistoricoLabel">Histórico da Requisição</h5>
        <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
      </div>
      <div class="modal-body" id="historico-conteudo">
        <p class="text-dark">Carregando...</p>
      </div>
      <div class="modal-footer d-flex justify-content-between">
        <a href="#" id="btnVerItensHistorico" class="btn btn-primary">Ver Itens</a>
        <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Fechar</button>
      </div>
    </div>
  </div>
</div>

<script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/js/bootstrap.bundle.min.js"></script>

<script>
document.addEventListener('DOMContentLoaded', function () {
    
    // --- Bloco 1: Modal 'Alterar Comprada' (Lógica preservada) ---
    var modalAlterar = document.getElementById('modalAlterarComprada');
    var formAlterar = document.getElementById('formAlterarComprada');
    var selectAcao = document.getElementById('select_acao');
    var blocoPrevisao = document.getElementById('bloco_alterar_previsao');
    var inputData = document.getElementById('input_data_previsao');
    var inputOcorrenciaData = document.getElementById('input_ocorrencia_data');
    var blocoReabrir = document.getElementById('bloco_reabrir');
    var inputOcorrenciaReabrir = document.getElementById('input_ocorrencia_reabrir');

    selectAcao.addEventListener('change', function () {
        var acao = this.value;
        blocoPrevisao.style.display = 'none';
        inputData.required = false;
        inputOcorrenciaData.required = false;
        blocoReabrir.style.display = 'none';
        inputOcorrenciaReabrir.required = false;

        if (acao === 'alterar_previsao') {
            blocoPrevisao.style.display = 'block';
            inputData.required = true;
            inputOcorrenciaData.required = true;
        } else if (acao === 'reabrir') {
            blocoReabrir.style.display = 'block';
            inputOcorrenciaReabrir.required = true;
        }
    });

    modalAlterar.addEventListener('show.bs.modal', function (event) {
        var button = event.relatedTarget;
        var idReq = button.getAttribute('data-idreq');
        document.getElementById('modal_id_requisicao').value = idReq;
        document.getElementById('modal_req_id_display').textContent = idReq;
        formAlterar.reset();
        blocoPrevisao.style.display = 'none';
        inputData.required = false;
        inputOcorrenciaData.required = false;
        blocoReabrir.style.display = 'none';
        inputOcorrenciaReabrir.required = false;
    });

    formAlterar.addEventListener('submit', function(event) {
        var acao = selectAcao.value;
        if (acao === 'alterar_previsao' && (inputData.value === '' || inputOcorrenciaData.value.trim() === '')) {
            alert('Nova data e motivo são obrigatórios.');
            event.preventDefault();
        } else if (acao === 'reabrir' && inputOcorrenciaReabrir.value.trim() === '') {
            alert('Motivo é obrigatório para reabrir.');
            event.preventDefault();
        } else if (acao === '') {
            alert('Selecione uma ação.');
            event.preventDefault();
        }
    });

    // --- Bloco 2: Modal de Histórico ---
    var modalHistorico = document.getElementById('modalHistorico');
    var modalBodyHistorico = document.getElementById('historico-conteudo');
    var modalTitleHistorico = document.getElementById('modalHistoricoLabel');
    var btnVerItens = document.getElementById('btnVerItensHistorico'); // Novo Botão

    modalHistorico.addEventListener('show.bs.modal', function (event) {
        var button = event.relatedTarget;
        var idReq = button.getAttribute('data-idreq');

        // Atualiza o href do botão
        btnVerItens.href = 'detalhes_requisicao.php?id_req=' + encodeURIComponent(idReq);

        modalTitleHistorico.textContent = 'Histórico da Requisição: ' + idReq;
        modalBodyHistorico.innerHTML = '<p class="text-dark">Carregando...</p>';

        fetch('buscar_historico.php?id_req=' + encodeURIComponent(idReq))
            .then(function(response) {
                if (!response.ok) { throw new Error('Erro na rede: ' + response.statusText); }
                return response.json();
            })
            .then(function(data) {
                var html = '';
                if (data.success && data.historico.length > 0) {
                    html = '<ul class="list-group">';
                    data.historico.forEach(function(item) {
                        html += '<li class="list-group-item text-dark" style="border: 1px solid #dee2e6; margin-bottom: 5px; border-radius: 5px;">';
                        html += '<small class="text-muted">' + item.data_registro_formatada + '</small><br>';
                        html += '<strong>Usuário:</strong> ' + item.nome_usuario;
                        if (item.ocorrencia) { html += '<br><strong>Ocorrência:</strong> ' + item.ocorrencia; }
                        if (item.data_previsao_nova_formatada) {
                            if (!item.data_previsao_antiga_formatada || item.data_previsao_antiga_formatada === 'N/A') {
                                html += '<br><strong>Previsão adicionada:</strong> ' + item.data_previsao_nova_formatada;
                            } else {
                                html += '<br><strong>Previsão alterada:</strong> de ' + item.data_previsao_antiga_formatada + ' para ' + item.data_previsao_nova_formatada;
                            }
                        }
                        html += '</li>';
                    });
                    html += '</ul>';
                } else if (data.success) {
                    html = '<p class="text-dark">Nenhum histórico encontrado.</p>';
                } else {
                    html = '<p class="text-danger">Erro: ' + data.message + '</p>';
                }
                modalBodyHistorico.innerHTML = html;
            })
            .catch(function(error) {
                modalBodyHistorico.innerHTML = '<p class="text-danger">Falha ao carregar: ' + error.message + '</p>';
            });
    });
});
</script>

</body>
</html>