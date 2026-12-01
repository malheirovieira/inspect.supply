# Abre o Supply desktop para testes: compila, sobe a API (janela própria) e abre o app.
# As chaves vêm do .env.local da raiz do repositório e ficam só na memória destes
# processos. Nada é gravado nem exibido. Uso:  powershell -ExecutionPolicy Bypass -File dotnet\abrir-supply.ps1
$ErrorActionPreference = 'Stop'
$dotnetDir = $PSScriptRoot
$raiz = Split-Path $dotnetDir -Parent
$envFile = Join-Path $raiz '.env.local'

if (-not (Test-Path $envFile)) { throw "Não achei $envFile. Ele precisa existir com as chaves do Supabase." }

# Carrega KEY=valor (ignora comentários; tira aspas) só neste processo e nos filhos.
foreach ($linha in Get-Content $envFile) {
    if ($linha -match '^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$') {
        $nome = $Matches[1]; $valor = $Matches[2]
        if ($valor.Length -ge 2 -and (($valor.StartsWith('"') -and $valor.EndsWith('"')) -or ($valor.StartsWith("'") -and $valor.EndsWith("'")))) {
            $valor = $valor.Substring(1, $valor.Length - 2)
        }
        [Environment]::SetEnvironmentVariable($nome, $valor, 'Process')
    }
}
foreach ($k in 'DATABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY') {
    if (-not [Environment]::GetEnvironmentVariable($k, 'Process')) { throw "Falta $k no .env.local." }
}

Write-Host 'Compilando...' -ForegroundColor Cyan
dotnet build (Join-Path $dotnetDir 'InspectSupply.slnx') -nologo -v q
if ($LASTEXITCODE -ne 0) { throw 'A compilação falhou.' }

if (Get-NetTCPConnection -LocalPort 5180 -State Listen -ErrorAction SilentlyContinue) {
    Write-Host 'A API já está rodando na porta 5180.' -ForegroundColor Yellow
} else {
    Write-Host 'Subindo a API em http://localhost:5180 (janela separada)...' -ForegroundColor Cyan
    $apiProj = Join-Path $dotnetDir 'src\InspectSupply.Api'
    $api = Start-Process powershell -PassThru -ArgumentList '-NoExit', '-Command', "Set-Location '$apiProj'; dotnet run --no-build --launch-profile http"
    $limite = (Get-Date).AddSeconds(60)
    while (-not (Get-NetTCPConnection -LocalPort 5180 -State Listen -ErrorAction SilentlyContinue)) {
        if ((Get-Date) -gt $limite) { throw 'A API não respondeu em 60 s. Veja a mensagem na janela da API.' }
        Start-Sleep -Milliseconds 500
    }
}

Write-Host 'Abrindo o app desktop...' -ForegroundColor Cyan
dotnet run --no-build --project (Join-Path $dotnetDir 'src\InspectSupply.Desktop')
