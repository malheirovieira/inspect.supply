<?php
require 'config.php';

$sql = "
SELECT 
    TPRODUTO.CODIGOPRD AS [Código do Produto],
    TPRODUTO.NOMEFANTASIA AS [Nome Fantasia],
    TPRODUTODEF.CODUNDCONTROLE AS [Unidade de Compra]
FROM TPRODUTO
INNER JOIN TPRODUTODEF 
    ON TPRODUTODEF.IDPRD = TPRODUTO.IDPRD 
    AND TPRODUTO.CODCOLPRD = TPRODUTODEF.CODCOLIGADA
WHERE  
    TPRODUTO.CODCOLPRD = '1'
    AND TPRODUTO.CODIGOPRD LIKE '1[1-7]%' 
    AND TPRODUTO.INATIVO = '0'
ORDER BY TPRODUTO.CODIGOPRD
";

$stmt = sqlsrv_query($conn, $sql);

if ($stmt === false) {
    die(print_r(sqlsrv_errors(), true));
}

echo "<table border='1'>";
echo "<tr><th>Código</th><th>Nome Fantasia</th><th>Unidade de Compra</th></tr>";

while ($row = sqlsrv_fetch_array($stmt, SQLSRV_FETCH_ASSOC)) {
    echo "<tr>";
    echo "<td>" . $row['Código do Produto'] . "</td>";
    echo "<td>" . $row['Nome Fantasia'] . "</td>";
    echo "<td>" . $row['Unidade de Compra'] . "</td>";
    echo "</tr>";
}

echo "</table>";

sqlsrv_close($conn);
?>
