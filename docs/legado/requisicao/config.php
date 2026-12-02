<?php
// Exibir erros em ambiente de desenvolvimento
ini_set('display_errors', 1);
error_reporting(E_ALL);

// ===============================
// 1️⃣ CONEXÃO SQL SERVER (PDO)
// ===============================
$sql_server_host = 'SERVERRM';
$sql_server_db   = 'CORPORERM';
$sql_server_user = '***';
$sql_server_pass = '***';

try {
    $pdo_sql_server = new PDO("sqlsrv:Server=$sql_server_host;Database=$sql_server_db", $sql_server_user, $sql_server_pass);
    $pdo_sql_server->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
} catch (PDOException $e) {
    die("Erro na conexão com o SQL Server: " . $e->getMessage());
}

// ===============================
// 2️⃣ CONEXÃO MYSQL (PDO)
// ===============================
$mysql_host    = 'localhost';
$mysql_db      = 'sistema_chamados';
$mysql_user    = '***';
$mysql_pass    = '***';
$mysql_charset = 'utf8';

$dsn_mysql = "mysql:host=$mysql_host;dbname=$mysql_db;charset=$mysql_charset";

$options_mysql = array(
    PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
    PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    PDO::ATTR_EMULATE_PREPARES => false,
);

try {
    $pdo_mysql = new PDO($dsn_mysql, $mysql_user, $mysql_pass, $options_mysql);
} catch (PDOException $e) {
    die("Erro na conexão com o MySQL (PDO): " . $e->getMessage());
}

// ===============================
// 3️⃣ CONEXÃO MYSQLI (LEGADO / COMPATIBILIDADE COM SISTEMA ATUAL)
// ===============================
$servidor = "localhost";
$usuario_bd = '***';
$senha_bd = '***';
$banco = "sistema_chamados";

$conn = new mysqli($servidor, $usuario_bd, $senha_bd, $banco);
if ($conn->connect_error) {
    die("Erro na conexão MySQLi: " . $conn->connect_error);
}
$conn->set_charset("utf8");

// Função para formatar o nome da empresa globalmente
function formatarEmpresa($nome) {
    // Procura por "BagCleaner" e troca por "Bag Cleaner"
    // Você pode adicionar outras regras aqui se precisar no futuro
    return str_replace('BagCleaner', 'Bag Cleaner', $nome);
}
?>
