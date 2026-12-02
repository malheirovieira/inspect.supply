<?php
session_start();
if (!isset($_SESSION['usuario_id'])) {
    header("Location: /requisicao/login_email.php");
    exit();
}

require_once 'config.php';

$id_requisicao = isset($_GET['id_req']) ? $_GET['id_req'] : '';
if ($id_requisicao === '') {
    die("ID da requisição não fornecido!");
}

// 1. Busca dados da requisição (Apenas uma vez)
$stmt_req = $pdo_mysql->prepare("SELECT * FROM requisicao WHERE id = ?");
$stmt_req->execute(array($id_requisicao));
$requisicao = $stmt_req->fetch();

if (!$requisicao) {
    die("Erro: Requisição com ID $id_requisicao não encontrada.");
}

$bloquearEdicao = ($requisicao['status'] != 'Rascunho');

// --- INÍCIO DA VALIDAÇÃO DE PERMISSÃO ---

// 2. Verifica se é ADMIN
$stmt_check_admin = $pdo_mysql->prepare("SELECT tipo FROM usuarios WHERE id = ?");
$stmt_check_admin->execute(array($_SESSION['usuario_id']));
$user_atual = $stmt_check_admin->fetch();
$eh_admin = ($user_atual && $user_atual['tipo'] == 'admin');

// Variáveis para facilitar a leitura
$id_dono_requisicao = $requisicao['id_usuario']; // ID salvo na requisição
$id_usuario_logado  = $_SESSION['usuario_id'];   // ID de quem está tentando acessar

// 3. Lógica de Bloqueio
if (!empty($id_dono_requisicao) && $id_dono_requisicao != $id_usuario_logado && !$eh_admin) {
    echo "<script>
            alert('Acesso Negado: Esta requisição pertence a outro usuário.');
            window.location.href = 'home.php';
          </script>";
    exit(); // Mata o script aqui para não carregar o resto da página
}

// --- FIM DA VALIDAÇÃO ---

// Lógica de manutenção e nome de exibição
if (isset($requisicao['manutencao']) && $requisicao['manutencao'] == 1 && !empty($requisicao['manutencao_nome'])) {
    $exibir_nome = $requisicao['manutencao_nome'];
} else {
    $exibir_nome = $requisicao['solicitante'];
}

$_SESSION['dados_requisicao_base'] = array(
    'departamento' => $requisicao['departamento'],
    'empresa' => $requisicao['empresa'],
    'solicitante' => $requisicao['solicitante']
);

// Busca os itens da lista
$stmt_itens = $pdo_mysql->prepare("SELECT * FROM requisicao_itens WHERE id_requisicao = ? ORDER BY id ASC");
$stmt_itens->execute(array($id_requisicao));
$itens_adicionados = $stmt_itens->fetchAll();

// Define qual script chamar para o autocomplete
$empresa = $requisicao['empresa'];
$script_busca_produto = ($empresa === "BagCleaner") ? "buscar_produtos_bag.php" : "buscar_produtos.php";

// --- NOVA LÓGICA DE EXIBIÇÃO DO NOME DA EMPRESA ---
// Se for BagCleaner, separa o nome. Caso contrário, usa o do banco.
$nome_empresa_exibicao = ($empresa == 'BagCleaner') ? 'Bag Cleaner' : $empresa;
// ---------------------------------------------------

?>

<!DOCTYPE html>
<html lang="pt-br">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Gerenciar Itens da Requisição #<?php echo $id_requisicao; ?></title>
    <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css" rel="stylesheet">
    <link href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.3/font/bootstrap-icons.css" rel="stylesheet">
    <link rel="stylesheet" href="https://code.jquery.com/ui/1.13.3/themes/base/jquery-ui.css">
    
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
            color: #003680;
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
            background: #003680 !important;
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

    <script>
    function confirmarInativar(id_req) {
        if (confirm("Tem certeza que deseja inativar esta requisição? Essa ação excluirá tudo que foi cadastrado.")) {
            window.location.href = "marcar_inativo.php?id_req=" + encodeURIComponent(id_req);
        }
    }
    </script>
</head>

<body>
<div class="container my-4">

    <div class="card">
        <div class="card-header card-header-custom header-dark">
            <div class="d-flex align-items-center">
                <i class="bi bi-file-earmark-text me-2 fs-4"></i>
                <h5 class="mb-0">Requisição <strong>#<?php echo htmlspecialchars($id_requisicao); ?></strong></h5>
            </div>
            <span class="badge bg-warning text-dark shadow-sm px-3 py-2"><?php echo htmlspecialchars($requisicao['status']); ?></span>
        </div>
        <div class="card-body bg-light">
            <div class="row g-3">
                
                <div class="col-md-3">
                    <small class="text-uppercase fw-bold text-muted" style="font-size: 0.7rem;">Solicitante</small>
                    <div class="d-flex align-items-center">
                        <i class="bi bi-person-circle me-1 text-dark"></i>
                        <?php if (!$bloquearEdicao): ?>
                            <input type="text" 
                                   id="input_solicitante" 
                                   class="form-control form-control-sm input-solicitante" 
                                   value="<?php echo htmlspecialchars($exibir_nome); ?>"
                                   title="Clique para editar o nome">
                            <span id="spinner_solicitante" class="ms-2 spinner-border spinner-border-sm text-primary" role="status" style="display:none;"></span>
                            <i id="icon_success_solicitante" class="bi bi-check-circle-fill text-success ms-2" style="display:none;"></i>
                        <?php else: ?>
                            <div class="fw-bold text-dark"><?php echo htmlspecialchars($exibir_nome); ?></div>
                        <?php endif; ?>
                    </div>
                </div>

                <div class="col-md-3">
                    <small class="text-uppercase fw-bold text-muted" style="font-size: 0.7rem;">Departamento</small>
                    <div class="fw-bold text-dark"><i class="bi bi-building me-1"></i> <?php echo htmlspecialchars($requisicao['departamento']); ?></div>
                </div>
                <div class="col-md-3">
                    <small class="text-uppercase fw-bold text-muted" style="font-size: 0.7rem;">Empresa</small>
                    <div class="fw-bold text-dark"><i class="bi bi-briefcase me-1"></i> <?php echo htmlspecialchars($nome_empresa_exibicao); ?></div>
                </div>
                <div class="col-md-3">
                    <small class="text-uppercase fw-bold text-muted" style="font-size: 0.7rem;">Data</small>
                    <div class="fw-bold text-dark"><i class="bi bi-calendar-event me-1"></i> <?php echo date("d/m/Y H:i", strtotime($requisicao['data_requisicao'])); ?></div>
                </div>
            </div>
        </div>
    </div>

    <div class="mb-4">
        <div class="d-flex align-items-center mb-2 text-white">
             <i class="bi bi-list-check fs-4 me-2"></i>
             <h4 class="mb-0">Itens na Lista</h4>
        </div>
        
        <div class="card shadow-sm">
            <div class="table-responsive" style="border-radius: 12px;">
                <table class="table table-custom align-middle mb-0">
                    <thead>
                        <tr>
                            <th>Cód.</th>
                            <th style="width: 40%;">Produto</th>
                            <th class="text-center">Qtde.</th>
                            <th class="text-center">Unid.</th>
                            <th>Detalhes</th>
                            <th class="text-center">Ação</th>
                        </tr>
                    </thead>
                    <tbody>
                        <?php if (empty($itens_adicionados)): ?>
                            <tr>
                                <td colspan="6" class="text-center py-5 text-muted">
                                    <i class="bi bi-cart-x fs-1 d-block mb-2 opacity-25"></i>
                                    Nenhum item adicionado. Utilize o formulário abaixo.
                                </td>
                            </tr>
                        <?php else: ?>
                            <?php foreach ($itens_adicionados as $item): ?>
                                <tr>
                                    <td class="fw-bold text-secondary"><?php echo htmlspecialchars($item['codigo_produto']); ?></td>
                                   <td>
        <?php echo htmlspecialchars($item['nome_produto']); ?>
        
        <?php if (!empty($item['imagem'])): ?>
            <a href="<?php echo htmlspecialchars($item['imagem']); ?>" target="_blank" class="text-decoration-none ms-2" title="Ver Imagem Anexada">
                <i class="bi bi-image text-primary"></i>
            </a>
        <?php endif; ?>
    </td>
                                    <td class="text-center text-muted"><?php echo htmlspecialchars($item['quantidade']); ?></td>
                                    <td class="text-center text-muted"><?php echo htmlspecialchars($item['unidade_medida']); ?></td>
                                    <td class="small text-muted"><?php echo htmlspecialchars($item['marca_modelo_obs']); ?></td>
                                    <td class="text-center">
                                        <?php if (!$bloquearEdicao): ?>
                                            <a href="editar_item.php?id_item=<?php echo $item['id']; ?>&id_req=<?php echo $id_requisicao; ?>" class="btn btn-outline-primary btn-sm"><i class="bi bi-pencil-square"></i></a>
                                        <?php else: ?>
                                            <i class="bi bi-lock text-muted"></i>
                                        <?php endif; ?>
                                    </td>
                                </tr>
                            <?php endforeach; ?>
                        <?php endif; ?>
                    </tbody>
                </table>
            </div>
        </div>
    </div>

    <div class="accordion shadow-sm mb-4" id="accordionForm" style="border-radius: 12px; overflow: hidden;">
        <div class="accordion-item bg-white border-0">
            <h2 class="accordion-header" id="headingOne">
                <button class="accordion-button collapsed py-3 bg-white text-dark shadow-none" type="button" data-bs-toggle="collapse" data-bs-target="#collapseOne" aria-expanded="false" aria-controls="collapseOne">
                    <span class="d-flex align-items-center text-primary">
                        <i class="bi bi-plus-circle-fill fs-4 me-2"></i> 
                        <span class="fs-5 fw-bold">Adicionar Novo Item</span>
                    </span>
                </button>
            </h2>
            <div id="collapseOne" class="accordion-collapse collapse" aria-labelledby="headingOne" data-bs-parent="#accordionForm">
                <div class="accordion-body p-4 bg-light">
                    
                    <form id="formRequisicaoItem">
                        <input type="hidden" name="id_requisicao" value="<?php echo htmlspecialchars($id_requisicao); ?>">

                        <div class="row g-4">
                            <div class="col-lg-6">
                                <fieldset class="h-100 shadow-sm">
                                    <legend><i class="bi bi-search me-1"></i> 1. Identificação</legend>
                                    
                                    <div class="mb-3">
                                        <label for="buscaProduto" class="form-label">Buscar Produto (Nome ou Código):</label>
                                        <div class="input-group">
                                            <span class="input-group-text bg-white border-end-0"><i class="bi bi-search text-muted"></i></span>
                                            <input type="text" class="form-control border-start-0" id="buscaProduto" placeholder="Digite para pesquisar..." required>
                                        </div>
                                        <div class="form-text">A lista aparecerá automaticamente após digitar 3 letras.</div>
                                    </div>

                                    <div class="row g-3">
                                        <div class="col-md-3">
                                            <label for="codigo_produto" class="form-label">Código</label>
                                            <input type="text" class="form-control text-center fw-bold" name="codigo_produto" id="codigo_produto" readonly tabindex="-1">
                                        </div>
                                        <div class="col-md-9">
                                            <label for="nome_produto" class="form-label">Descrição do Sistema</label>
                                            <textarea class="form-control" id="nome_produto" name="nome_produto" rows="1" readonly tabindex="-1" style="resize: none;"></textarea>
                                        </div>
                                    </div>
                                </fieldset>
                            </div>

                            <div class="col-lg-6">
                                <fieldset class="h-100 shadow-sm">
                                    <legend><i class="bi bi-sliders me-1"></i> 2. Detalhes</legend>
                                    
                                    <div class="row g-3">
                                        <div class="col-md-4">
                                            <label for="quantidade" class="form-label ">Quantidade*</label>
                                            <input type="number" class="form-control " step="any" name="quantidade" id="quantidade" min="0" required >
                                        </div>
                                        <div class="col-md-4">
                                            <label for="unidade_produto" class="form-label">Unidade</label>
                                            <input type="text" class="form-control" name="unidade_medida" id="unidade_produto" readonly tabindex="-1">
                                        </div>
                                        <div class="col-md-4">
                                            <label for="data_necessidade" class="form-label">Data de Necessidade*</label>
                                            <input type="date" class="form-control" name="data_necessidade" id="data_necessidade" min="<?php echo date("Y-m-d"); ?>" required>

                                        </div>
                                    </div>

                                    <div class="row g-3 mt-1">
                                        <div class="col-md-5">
                                            <label for="opcao_equipamento" class="form-label">Número do Equipamento?</label>
                                            <select class="form-select" id="opcao_equipamento">
                                                <option value="nao" selected>Não</option>
                                                <option value="sim">Sim</option>
                                            </select>
                                        </div>
                                        <div class="col-md-7" id="container_num_equipamento" style="display: none;">
                                            <label for="equipamento_num" class="form-label">Número*</label>
                                            <input type="text" class="form-control border-warning" name="equipamento_num" id="equipamento_num" value="0" required>
                                        </div>
                                    </div>

                                    <div class="row g-3 mt-1">
                                        <div class="col-md-6">
                                            <label for="marca_modelo_obs" class="form-label">Marca/Modelo*</label>
                                            <input type="text" class="form-control" name="marca_modelo_obs" id="marca_modelo_obs" maxlength="30" required>
                                        </div>
                                        <div class="col-md-6">
                                            <label for="local_uso" class="form-label">Local de Uso*</label>
                                            <input type="text" class="form-control" name="local_uso" maxlength="30" id="local_uso" required>
                                        </div>
                                    </div>
                                </fieldset>
                            </div>
                        </div>

                        <fieldset class="mt-3 shadow-sm">
                            <legend><i class="bi bi-chat-text me-1"></i> 3. Descrição de Uso / Aplicação*</legend>
                            <textarea class="form-control" name="descricao_uso" id="descricao_uso" maxlength="160" rows="2" placeholder="Descreva a aplicação deste item (Obrigatório, Máx 160 caracteres)." required></textarea>
                        </fieldset>

                        <?php if ($empresa != 'BagCleaner'): ?>
                        <fieldset class="mt-3 shadow-sm">
                            <legend><i class="bi bi-image me-1"></i> 4. Imagem do Item (Opcional)</legend>
                            <div class="row">
                                <div class="col-md-12">
                                    <input type="file" class="form-control" name="item_imagem" id="item_imagem" accept="image/*">
                                    <div class="form-text">Formatos aceitos: JPG, PNG, JPEG. Máximo 2MB.</div>
                                </div>
                            </div>
                        </fieldset>
                        <?php endif; ?>

                        <div class="d-flex justify-content-end gap-2 mt-4">
                            <button type="reset" class="btn btn-outline-secondary"><i class="bi bi-eraser"></i> Limpar</button>
                            <?php if (!$bloquearEdicao): ?>
                                <button type="submit" class="btn btn-success btn-custom-lg shadow"><i class="bi bi-check-lg"></i> Adicionar Item</button>
                            <?php endif; ?>
                        </div>
                    </form>
                </div>
            </div>
        </div>
    </div>

    <div class="card">
        <div class="card-header card-header-custom">
            <h6 class="mb-0 fw-bold text-secondary">Observações Gerais</h6>
            <span id="status_observacao" class="badge rounded-pill bg-secondary" style="display:none;">Salvo</span>
        </div>
        <div class="card-body">
            <form id="formObservacaoRequisicao">
                <input type="hidden" name="id_requisicao" value="<?php echo htmlspecialchars($id_requisicao); ?>">
                <div class="mb-3">
                    <textarea name="observacao" id="observacao" class="form-control" rows="3" placeholder="Salvamento automático..."><?php echo htmlspecialchars($requisicao['observacao']); ?></textarea>
                </div>
            </form>
            
            <div class="d-flex flex-wrap justify-content-between align-items-center mt-4 pt-3 border-top">
                <a href="home.php" class="btn btn-link text-decoration-none fw-bold text-primary ps-0">
                    <i class="bi bi-arrow-left"></i> Voltar ao menu
                </a>

                <div class="d-flex gap-2">

                
                    <?php if ($requisicao['status'] == 'Rascunho'): ?>
                        <a href="visualizar_rascunho.php?id_req=<?php echo $id_requisicao; ?>" class="btn btn-outline-primary shadow-sm">
                            <i class="bi bi-save me-1"></i> Salvar Rascunho
                        </a>
                        <?php if (!empty($itens_adicionados)): ?>
                            <a href="gerar_pdf.php?id_req=<?php echo $id_requisicao; ?>" class="btn btn-outline-dark shadow-sm" target="_blank">
                                <i class="bi bi-printer"></i> PDF
                            </a>
                        <?php else: ?>
                            <button type="button" class="btn btn-outline-secondary disabled" title="Adicione itens para gerar o PDF">
                                <i class="bi bi-printer"></i> PDF
                            </button>
                        <?php endif; ?>

                        <?php if (!empty($itens_adicionados)): ?>
                            <a href="confirmar_requisicao.php?id_req=<?php echo $id_requisicao; ?>" class="btn btn-success shadow btn-custom-lg" onclick="return confirm('Confirmar requisição?');">
                                <i class="bi bi-check-circle-fill me-2"></i> Confirmar Requisição
                            </a>
                        <?php else: ?>
                            <button class="btn btn-secondary disabled btn-custom-lg">Confirmar Requisição</button>
                        <?php endif; ?>

                    <?php else: ?>
                        
                        <?php if (!empty($itens_adicionados)): ?>
                            <a href="gerar_pdf.php?id_req=<?php echo $id_requisicao; ?>" class="btn btn-dark shadow-sm" target="_blank"><i class="bi bi-file-pdf-fill"></i> Gerar Requisição</a>
                        <?php else: ?>
                             <button class="btn btn-secondary disabled"><i class="bi bi-file-pdf-fill"></i> Gerar Requisição (Vazio)</button>
                        <?php endif; ?>

                    <?php endif; ?>
                </div>
            </div>
        </div>
    </div>

</div>

<script src="https://code.jquery.com/jquery-3.7.1.min.js"></script>
<script src="https://cdnjs.cloudflare.com/ajax/libs/jquery.mask/1.14.16/jquery.mask.min.js"></script>
<script src="https://code.jquery.com/ui/1.13.3/jquery-ui.min.js"></script>
<script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/js/bootstrap.bundle.min.js"></script>

<script>
$(function() {
    
    // -----------------------------------------------------------------
    // SCRIPT DE VERIFICAÇÃO AUTOMÁTICA DE STATUS (NOVO CÓDIGO AQUI)
    // -----------------------------------------------------------------
    
    // Pega o status que a página carregou inicialmente
    var statusInicial = "<?php echo $requisicao['status']; ?>";

    // Só inicia a verificação se a página tiver carregado como Rascunho.
    // Se ela já carregou como "Aberto" ou outro, não precisa verificar para bloquear.
    if (statusInicial == 'Rascunho') {
        
        setInterval(function() {
            // Chama o arquivo auxiliar via AJAX
            $.ajax({
                url: 'verificar_status_ajax.php', 
                method: 'GET',
                data: { id_req: '<?php echo $id_requisicao; ?>' },
                success: function(retorno) {
                    var statusServidor = retorno.trim();
                    
                    // Se o servidor retornou algo E for diferente de Rascunho
                    if (statusServidor !== '' && statusServidor !== 'Rascunho') {
                        // Recarrega a página. Ao recarregar, o PHP do topo
                        // vai detectar que não é rascunho e bloqueará a edição.
                        window.location.reload();
                    }
                }
            });
        }, 5000); // 5000 milissegundos = 5 segundos
    }

    // -----------------------------------------------------------------
    // FIM DO SCRIPT DE VERIFICAÇÃO
    // -----------------------------------------------------------------


    // Configuração do Autocomplete
    $("#buscaProduto").autocomplete({
        source: "<?php echo $script_busca_produto; ?>",
        minLength: 3,
        delay: 300,
        select: function(event, ui) {
            event.preventDefault();
            $("#buscaProduto").val(ui.item.label);
            $("#codigo_produto").val(ui.item.value);
            $("#nome_produto").val(ui.item.desc);
            
            // Pega a unidade e joga para maiúsculo para garantir
            var unidade = ui.item.unid.toUpperCase();
            $("#unidade_produto").val(unidade);
            
            // --- LÓGICA DE UNIDADE NO SELEÇÃO ---
            var campoQtd = $("#quantidade");
            if (unidade === 'UN') {
                // Se for UN, define passo 1 e minimo 1
                campoQtd.attr('step', '1');
                campoQtd.attr('min', '1');
                campoQtd.attr('placeholder', '');
            } else {
                // Se for outra coisa (KG, MT, L), permite decimais e acima de 0
                campoQtd.attr('step', 'any');
                campoQtd.attr('min', '0.001'); // Um valor bem baixo acima de 0
                campoQtd.attr('placeholder', '0.00');
            }
            // -------------------------------------
            
            setTimeout(function(){ $("#quantidade").focus(); }, 100);
        },
        focus: function(event, ui) {
            event.preventDefault();
        }
    });

    // Tratamento de formulário e envio AJAX (Adicionar Item)
    $("#formRequisicaoItem").on("submit", function(event) {
        event.preventDefault();
        
        if ($("#codigo_produto").val() === '') {
            alert("Por favor, selecione um produto da lista de busca.");
            $("#buscaProduto").focus();
            return;
        }

        // --- VALIDAÇÃO DA QUANTIDADE VS UNIDADE ---
        var unidade = $("#unidade_produto").val().toUpperCase();
        var quantidade = parseFloat($("#quantidade").val());

        // Verifica se a quantidade é um número válido
        if (isNaN(quantidade)) {
            alert("Digite uma quantidade válida.");
            $("#quantidade").focus();
            return;
        }

        if (unidade === 'UN') {
            // Regra: Não permitir abaixo de 1
            if (quantidade < 1) {
                alert("Para produtos com unidade 'UN', a quantidade mínima é 1.");
                $("#quantidade").focus();
                return; // Para o envio
            }
        } else {
            // Regra para outras unidades: deve ser maior que 0
            if (quantidade <= 0) {
                alert("A quantidade deve ser maior que 0.");
                $("#quantidade").focus();
                return; // Para o envio
            }
        }
        // ------------------------------------------

        var btn = $(this).find('button[type="submit"]');
        var btnHtml = btn.html();
        btn.prop('disabled', true).html('Salvando...');

        // --- MUDANÇA AQUI: USAR FORMDATA PARA ENVIAR ARQUIVOS ---
        var formData = new FormData(this);

        $.ajax({
            url: 'salvar_item.php',
            type: 'POST',
            data: formData,
            contentType: false, // Obrigatório para envio de arquivos
            processData: false, // Obrigatório para envio de arquivos
            success: function(response) {
                // Verifica se o PHP retornou algum erro textual
                if(response.trim() !== '' && response.indexOf('Erro') > -1) {
                      alert(response);
                      btn.prop('disabled', false).html(btnHtml);
                } else {
                      location.reload();
                }
            },
            error: function(xhr) {
                alert("Erro ao salvar: " + xhr.responseText);
                btn.prop('disabled', false).html(btnHtml);
            }
        });
    });

    // Lógica para Salvar Solicitante
    var solicitanteOriginal = $("#input_solicitante").val();
    
    $("#input_solicitante").on("change blur", function() {
        var novoNome = $(this).val().trim();
        
        if (novoNome !== "" && novoNome !== solicitanteOriginal) {
            $("#spinner_solicitante").show();
            $("#icon_success_solicitante").hide();
            
            $.ajax({
                url: 'salvar_solicitante.php',
                type: 'POST',
                data: {
                    id_requisicao: "<?php echo $id_requisicao; ?>",
                    solicitante: novoNome
                },
                success: function(response) {
                    $("#spinner_solicitante").hide();
                    $("#icon_success_solicitante").fadeIn().delay(2000).fadeOut();
                    solicitanteOriginal = novoNome; 
                },
                error: function(xhr) {
                    $("#spinner_solicitante").hide();
                    alert("Erro ao alterar solicitante: " + xhr.responseText);
                    $("#input_solicitante").val(solicitanteOriginal); 
                }
            });
        }
    });

    // Lógica de Equipamento (Sim/Não)
    $('#opcao_equipamento').change(function() {
        if ($(this).val() === 'sim') {
            $('#container_num_equipamento').slideDown();
            $('#equipamento_num').val('').focus();
        } else {
            $('#container_num_equipamento').slideUp();
            $('#equipamento_num').val('0');
        }
    });

    // Reset do formulário
    $('button[type="reset"]').click(function() {
        setTimeout(function() {
            $('#container_num_equipamento').hide();
            $('#opcao_equipamento').val('nao');
            
            // Reseta os atributos do campo quantidade
            $("#quantidade").attr('step', 'any').attr('min', '0');
            
            $('#buscaProduto').focus();
        }, 50);
    });

    // Salvamento automático de observação
    var timeoutObs;
    $('#observacao').on('input', function() {
        clearTimeout(timeoutObs);
        $('#status_observacao').show().text('Digitando...').removeClass('bg-success').addClass('bg-warning text-dark');
        timeoutObs = setTimeout(function() {
            $.post('salvar_observacao.php', $('#formObservacaoRequisicao').serialize(), function() {
                $('#status_observacao').text('Salvo').removeClass('bg-warning text-dark').addClass('bg-success text-white').fadeOut(3000);
            });
        }, 1000);
    });
});
</script>

</body>
</html>