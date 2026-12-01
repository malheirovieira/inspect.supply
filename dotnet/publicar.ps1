# Gera uma versão salva do SUPPLY para testes: app desktop + API, cada um em um .exe
# único (não precisa do .NET instalado), mais o atalho "Abrir SUPPLY.cmd".
# Uso:  powershell -ExecutionPolicy Bypass -File dotnet\publicar.ps1
# Saída: dotnet\publicacao\<versão>\   (fora do git)
# Nenhuma chave vai para a pasta: o atalho lê o .env.local do repositório na hora de abrir.
$ErrorActionPreference = 'Stop'
$dotnetDir = $PSScriptRoot
$raiz = Split-Path $dotnetDir -Parent
$csproj = Join-Path $dotnetDir 'src\InspectSupply.Desktop\InspectSupply.Desktop.csproj'
$versao = ([xml](Get-Content $csproj)).Project.PropertyGroup.Version | Where-Object { $_ } | Select-Object -First 1
if (-not $versao) { $versao = 'dev' }
$destino = Join-Path $dotnetDir "publicacao\$versao"

if (Test-Path $destino) { Remove-Item $destino -Recurse -Force }
New-Item -ItemType Directory -Force $destino | Out-Null

$comum = @('-c', 'Release', '-r', 'win-x64', '--self-contained', 'true', '-p:PublishSingleFile=true',
           '-p:IncludeNativeLibrariesForSelfExtract=true', '-p:DebugType=none', '-nologo', '-v', 'q')

Write-Host "Publicando o app desktop $versao..." -ForegroundColor Cyan
dotnet publish $csproj @comum -o (Join-Path $destino 'app')
if ($LASTEXITCODE -ne 0) { throw 'Falha ao publicar o app desktop.' }

Write-Host 'Publicando a API...' -ForegroundColor Cyan
dotnet publish (Join-Path $dotnetDir 'src\InspectSupply.Api\InspectSupply.Api.csproj') @comum -o (Join-Path $destino 'api')
if ($LASTEXITCODE -ne 0) { throw 'Falha ao publicar a API.' }

# Atalho: sobe a API escondida (chaves do .env.local só na memória), abre o app e
# encerra a API quando o app fecha.
$envLocal = Join-Path $raiz '.env.local'
$iniciar = @"
# Abre o SUPPLY $versao (gerado por publicar.ps1). Não contém chaves: lê o .env.local abaixo.
`$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName PresentationFramework
`$pasta = `$PSScriptRoot
`$envFile = '$envLocal'
if (-not (Test-Path `$envFile)) { [System.Windows.MessageBox]::Show("Não achei `$envFile.") | Out-Null; exit 1 }
foreach (`$linha in Get-Content `$envFile) {
    if (`$linha -match '^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$') {
        `$v = `$Matches[2]
        if (`$v.Length -ge 2 -and ((`$v.StartsWith('"') -and `$v.EndsWith('"')) -or (`$v.StartsWith("'") -and `$v.EndsWith("'")))) { `$v = `$v.Substring(1, `$v.Length - 2) }
        [Environment]::SetEnvironmentVariable(`$Matches[1], `$v, 'Process')
    }
}
`$env:ASPNETCORE_URLS = 'http://localhost:5180'
`$api = `$null
if (-not (Get-NetTCPConnection -LocalPort 5180 -State Listen -ErrorAction SilentlyContinue)) {
    `$api = Start-Process (Join-Path `$pasta 'api\InspectSupply.Api.exe') -WorkingDirectory (Join-Path `$pasta 'api') -WindowStyle Hidden -PassThru
    `$limite = (Get-Date).AddSeconds(60)
    while (-not (Get-NetTCPConnection -LocalPort 5180 -State Listen -ErrorAction SilentlyContinue)) {
        if (`$api.HasExited -or (Get-Date) -gt `$limite) { [System.Windows.MessageBox]::Show('A API do SUPPLY não iniciou. Rode dotnet\abrir-supply.ps1 para ver a mensagem de erro.', 'SUPPLY') | Out-Null; exit 1 }
        Start-Sleep -Milliseconds 400
    }
}
`$app = Start-Process (Join-Path `$pasta 'app\InspectSupply.exe') -WorkingDirectory (Join-Path `$pasta 'app') -PassThru
`$app.WaitForExit()
if (`$api -and -not `$api.HasExited) { Stop-Process -Id `$api.Id -Force }
"@
[IO.File]::WriteAllText((Join-Path $destino 'iniciar.ps1'), $iniciar, (New-Object Text.UTF8Encoding $true))
$cmd = "@echo off`r`nstart `"`" /min powershell -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"%~dp0iniciar.ps1`"`r`n"
[IO.File]::WriteAllText((Join-Path $destino 'Abrir SUPPLY.cmd'), $cmd, (New-Object Text.ASCIIEncoding))

Write-Host ''
Write-Host "Pronto: $destino" -ForegroundColor Green
Get-ChildItem $destino -Recurse -File -Include *.exe, *.cmd | ForEach-Object { '{0,8:N1} MB  {1}' -f ($_.Length / 1MB), $_.FullName.Substring($destino.Length + 1) }
