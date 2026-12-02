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
// Define quais colunas podem ser ordenadas e seus campos no SQL
$colunas_permitidas = array(
    'id' => 'r.id',
    'solicitante' => 'solicitante_nome', // Alias definido na query
    'departamento' => 'r.departamento'
);

// Captura os parâmetros (com validação simples para PHP 5.6)
$ordemInput = isset($_GET['ordem']) ? $_GET['ordem'] : 'id';
$direcaoInput = isset($_GET['direcao']) ? strtoupper($_GET['direcao']) : 'DESC';

// Valida a coluna (se não estiver na lista, ordena por ID)
$ordemSql = array_key_exists($ordemInput, $colunas_permitidas) ? $colunas_permitidas[$ordemInput] : 'r.id';

// Valida a direção
$direcaoSql = ($direcaoInput === 'ASC') ? 'ASC' : 'DESC';
// -----------------------------------

// Usando array() para compatibilidade com PHP 5.6
$params = array();

// --- Filtra por 'Cancelado' e 'Engebag' ---
$sql_where = " WHERE r.status = 'Cancelado' AND r.empresa = 'Engebag' ";

// Adiciona filtros de busca à variável $sql_where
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

// --- Contagem Total (Query Otimizada) ---
$sql_conta = "SELECT COUNT(DISTINCT r.id) FROM requisicao AS r " . $sql_where;
$stmt_conta = $pdo_mysql->prepare($sql_conta);
$stmt_conta->execute($params); 
$total_rows = $stmt_conta->fetchColumn();
$total_paginas = ceil($total_rows / $limite);

// --- Busca Paginada (Query Completa) ---
$sql_select = "
    SELECT DISTINCT
        r.id,
        r.departamento,
        r.manutencao,
        r.manutencao_nome,
        CASE 
            WHEN r.manutencao = 1 THEN r.manutencao_nome 
            ELSE r.solicitante 
        END AS solicitante_nome,
        r.empresa,
        (SELECT h.ocorrencia 
         FROM requisicao_historico h 
         WHERE h.id_requisicao = r.id COLLATE utf8mb4_unicode_ci
           AND h.ocorrencia IS NOT NULL 
         ORDER BY h.data_registro DESC 
         LIMIT 1) AS ultima_ocorrencia,
        GROUP_CONCAT(DISTINCT ri.descricao_uso SEPARATOR ' | ') AS descricoes_uso
";

// ALTERAÇÃO AQUI: Inserção dinâmica da ordem e direção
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

// --- Função Helper para gerar links de ordenação ---
function gerarLinkOrdenacao($colunaKey, $titulo, $ordemAtual, $direcaoAtual) {
    // Clona os parâmetros GET atuais para manter filtros
    $novosParams = $_GET;
    
    // Define a nova direção
    if ($ordemAtual === $colunaKey) {
        $novaDirecao = ($direcaoAtual === 'DESC') ? 'ASC' : 'DESC';
        $icone = ($direcaoAtual === 'ASC') ? ' <i class="bi bi-caret-up-fill"></i>' : ' <i class="bi bi-caret-down-fill"></i>';
    } else {
        $novaDirecao = 'DESC'; // Padrão ao mudar de coluna
        $icone = ' <i class="bi bi-arrow-down-up text-secondary" style="font-size:0.8em; opacity:0.5;"></i>';
    }

    $novosParams['ordem'] = $colunaKey;
    $novosParams['direcao'] = $novaDirecao;
    $novosParams['pagina'] = 1; // Volta para página 1 ao ordenar
    
    $url = '?' . http_build_query($novosParams);
    
    return '<a href="' . $url . '" class="text-white text-decoration-none d-block">' . $titulo . $icone . '</a>';
}
?>
<!DOCTYPE html>
<html lang="pt-BR">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Requisições Canceladas</title>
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
         #historico-conteudo { word-wrap: break-word; overflow-wrap: break-word; }
        #historico-conteudo .list-group-item { white-space: normal; }
        /* Estilo para link do cabeçalho */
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
    <h3 class="mb-4">Requisições Canceladas (Engebag)</h3>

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
            <label class="form-label">De (Data da Requisição)</label>
            <input type="date" name="data_inicio" value="<?= htmlspecialchars($dataInicio) ?>" class="form-control">
        </div>
        <div class="col-md-2">
            <label class="form-label">Até (Data da Requisição)</label>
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
                    <th><?= gerarLinkOrdenacao('solicitante', 'Solicitante', $ordemInput, $direcaoInput) ?></th>
                    <th><?= gerarLinkOrdenacao('departamento', 'Departamento', $ordemInput, $direcaoInput) ?></th>
                    <th>Descrição de Uso</th>
                    <th>Motivo (Última Ocorrência)</th>
                    <th>Ações</th>
                </tr>
            </thead>
            <tbody>
            <?php if (empty($requisicoes)): ?>
                <tr>
                    <td colspan="6" class="text-center">Nenhuma requisição cancelada encontrada.</td>
                </tr>
            <?php else: ?>
                <?php foreach ($requisicoes as $req): ?>
                    <tr>
                        <td><?= preg_replace('/^[A-Za-z]+-/', '', $req['id']);?></td>
                        <td>
                            <?= htmlspecialchars($req['solicitante_nome']) ?>
                            <?php if ($req['manutencao'] == 1): ?>
                            <?php endif; ?>
                        </td>
                        <td><?= htmlspecialchars($req['departamento']) ?></td>
                        <td><?= htmlspecialchars($req['descricoes_uso']) ?></td>
                        
          <td>
  <?php
    if (!empty($req['ultima_ocorrencia'])) {
        $ocorrencia = $req['ultima_ocorrencia'];
        if (strpos($ocorrencia, 'Motivo:') !== false) {
            $partes = explode('Motivo:', $ocorrencia, 2);
            if (isset($partes[1])) {
                $ocorrencia = trim($partes[1]);
            }
        }
        if (strlen($ocorrencia) > 100) {
            echo htmlspecialchars(substr($ocorrencia, 0, 100)) . '...';
        } else {
            echo htmlspecialchars($ocorrencia);
        }
    } else {
        echo 'N/A';
    }
  ?>
</td>
                        
                        <td class="d-flex gap-1">
                            <button type="button" class="btn btn-sm btn-success btn-reabrir" 
                                    data-bs-toggle="modal" 
                                    data-bs-target="#modalReabrir"
                                    data-idreq="<?= htmlspecialchars($req['id']) ?>">
                                Reabrir
                            </button>
                                                            <a href="../../gerar_pdf.php?id_req=<?= urlencode($req['id']) ?>" class="btn btn-sm btn-pdf" target="_blank">📄 PDF</a>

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
                <li class="page-item"><a class="page-link" href="<?= $urlBase ?>&pagina=1" title="Primeira Página">&laquo;</a></li>
                <li class="page-item"><a class="page-link" href="<?= $urlBase ?>&pagina=<?= $pagina - 1 ?>" title="Página Anterior">&lsaquo;</a></li>
            <?php else: ?>
                <li class="page-item disabled"><span class="page-link">&laquo;</span></li>
                <li class="page-item disabled"><span class="page-link">&lsaquo;</span></li>
            <?php endif; ?>
            <?php for ($i = 1; $i <= $total_paginas; $i++): ?>
                <li class="page-item <?= $i == $pagina ? 'active' : '' ?>"><a class="page-link" href="<?= $urlBase ?>&pagina=<?= $i ?>"><?= $i ?></a></li>
            <?php endfor; ?>
            <?php if ($pagina < $total_paginas): ?>
                <li class="page-item"><a class="page-link" href="<?= $urlBase ?>&pagina=<?= $pagina + 1 ?>" title="Próxima Página">&rsaquo;</a></li>
                <li class="page-item"><a class="page-link" href="<?= $urlBase ?>&pagina=<?= $total_paginas ?>" title="Última Página">&raquo;</a></li>
            <?php else: ?>
                <li class="page-item disabled"><span class="page-link">&rsaquo;</span></li>
                <li class="page-item disabled"><span class="page-link">&raquo;</span></li>
            <?php endif; ?>
        </ul>
    </nav>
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

<div class="modal fade" id="modalReabrir" tabindex="-1" aria-labelledby="modalReabrirLabel" aria-hidden="true">
  <div class="modal-dialog modal-dialog-centered">
    <div class="modal-content">
      <div class="modal-header">
        <h5 class="modal-title text-dark" id="modalReabrirLabel">Reabrir Requisição</h5>
        <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
      </div>
      <form action="reabrir_requisicao.php" method="POST" id="formReabrir">
        <div class="modal-body text-dark">
          <p>Você está reabrindo a Requisição <strong id="modal_reabrir_id_display"></strong>.</p>
          <input type="hidden" name="id_requisicao" id="modal_reabrir_id_requisicao">
          
          <div class="mb-3">
            <label for="input_motivo_reabrir" class="form-label">Motivo para Reabrir:*</label>
            <textarea class="form-control" name="motivo_reabrir" id="input_motivo_reabrir" rows="4" required></textarea>
          </div>
        </div>
        <div class="modal-footer">
          <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancelar</button>
          <button type="submit" class="btn btn-success">Confirmar Reabertura</button>
        </div>
      </form>
    </div>
  </div>
</div>
<script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/js/bootstrap.bundle.min.js"></script>

<script>
document.addEventListener('DOMContentLoaded', function () {
    
    // --- Bloco 1: Modal de Histórico (Atualizado) ---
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
                } else if (data.success) { html = '<p class="text-dark">Nenhum histórico encontrado.</p>'; } 
                  else { html = '<p class="text-danger">Erro: ' + data.message + '</p>'; }
                modalBodyHistorico.innerHTML = html;
            })
            .catch(function(error) {
                modalBodyHistorico.innerHTML = '<p class="text-danger">Falha ao carregar: ' + error.message + '</p>';
            });
    });

    // --- Bloco 2: Modal de Reabertura ---
    var modalReabrir = document.getElementById('modalReabrir');
    var formReabrir = document.getElementById('formReabrir');
    var inputMotivoReabrir = document.getElementById('input_motivo_reabrir');

    modalReabrir.addEventListener('show.bs.modal', function (event) {
        var button = event.relatedTarget;
        var idReq = button.getAttribute('data-idreq');
        
        document.getElementById('modal_reabrir_id_requisicao').value = idReq;
        document.getElementById('modal_reabrir_id_display').textContent = idReq;
        
        formReabrir.reset();
    });

    formReabrir.addEventListener('submit', function(event) {
        if (inputMotivoReabrir.value.trim() === '') {
            alert('Por favor, informe o Motivo para reabrir.');
            event.preventDefault();
        }
    });
});
</script>

</body>
</html>