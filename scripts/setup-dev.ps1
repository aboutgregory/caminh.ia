<#
.SYNOPSIS
  Prepara uma máquina Windows para desenvolver o caminh.ia (idempotente: pode rodar de novo).

.DESCRIPTION
  1. confere/instala os pré-requisitos (Git, Python 3.12, Node LTS, GitHub CLI) via winget
  2. cria backend/.venv e instala o backend com as dependências de desenvolvimento
  3. instala o frontend (npm ci)
  4. cria backend/.env e frontend/.env a partir dos .env.example (sem sobrescrever)
  5. instala o hook de pre-commit (detect-secrets)
  6. registra a ponte MCP Antigravity -> Claude Code no mcp_config.json do Antigravity
  7. verifica: testes do backend + build do frontend

  Tudo roda com "python -m ..." porque o Controle de Aplicativos do Windows pode bloquear
  os .exe gerados pelo pip dentro do venv.

.EXAMPLE
  git clone https://github.com/aboutgregory/caminh.ia.git caminh.ia
  cd caminh.ia
  powershell -ExecutionPolicy Bypass -File scripts\setup-dev.ps1
#>
[CmdletBinding()]
param(
    [switch]$SkipInstall,   # não tenta instalar pré-requisitos via winget
    [switch]$SkipVerify     # pula testes e build no final
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

function Step($msg) { Write-Host "`n==> $msg" -ForegroundColor Magenta }
function Ok($msg)   { Write-Host "    ok: $msg" -ForegroundColor Green }
function Warn($msg) { Write-Host "    atenção: $msg" -ForegroundColor Yellow }

function Refresh-Path {
    $env:Path = [Environment]::GetEnvironmentVariable("Path", "Machine") + ";" + [Environment]::GetEnvironmentVariable("Path", "User")
}

function Ensure-Tool($name, $check, $wingetId) {
    $found = Get-Command $check -ErrorAction SilentlyContinue
    if ($found) { Ok "$name ($($found.Source))"; return }
    if ($SkipInstall) { throw "$name não encontrado e -SkipInstall foi usado." }
    $answer = Read-Host "    $name não encontrado. Instalar via winget ($wingetId)? [S/n]"
    if ($answer -and $answer -notmatch '^[sSyY]') { throw "$name é necessário." }
    winget install --id $wingetId -e --accept-package-agreements --accept-source-agreements
    Refresh-Path
    if (-not (Get-Command $check -ErrorAction SilentlyContinue)) {
        throw "$name instalado, mas não está no PATH. Feche e reabra o terminal e rode o script de novo."
    }
    Ok "$name instalado"
}

# ------------------------------------------------------------------ 1. pré-requisitos
Step "pré-requisitos"
Refresh-Path
Ensure-Tool "Git"            "git"  "Git.Git"
Ensure-Tool "Python 3.12"    "py"   "Python.Python.3.12"
Ensure-Tool "Node.js LTS"    "node" "OpenJS.NodeJS.LTS"
Ensure-Tool "GitHub CLI"     "gh"   "GitHub.cli"
$pyVersion = & py -3.12 --version 2>$null
if (-not $pyVersion) { throw "Python 3.12 não encontrado pelo launcher 'py'. Instale Python.Python.3.12." }
Ok $pyVersion

# ------------------------------------------------------------------ 2. backend
Step "backend (backend/.venv)"
$venvPy = Join-Path $Root "backend\.venv\Scripts\python.exe"
if (-not (Test-Path $venvPy)) {
    & py -3.12 -m venv (Join-Path $Root "backend\.venv")
    Ok "venv criado"
} else { Ok "venv já existe" }
& $venvPy -m pip install --quiet --upgrade pip
Push-Location (Join-Path $Root "backend")
& $venvPy -m pip install --quiet -e ".[dev]"
Pop-Location
Ok "dependências do backend instaladas"

# ------------------------------------------------------------------ 3. frontend
Step "frontend (npm ci)"
Push-Location (Join-Path $Root "frontend")
npm ci --no-audit --no-fund
Pop-Location
Ok "dependências do frontend instaladas"

# ------------------------------------------------------------------ 4. .env
Step "arquivos .env (nunca versionados)"
foreach ($dir in @("backend", "frontend")) {
    $envFile = Join-Path $Root "$dir\.env"
    $example = Join-Path $Root "$dir\.env.example"
    if (Test-Path $envFile) { Ok "$dir\.env já existe (mantido)" }
    elseif (Test-Path $example) {
        Copy-Item $example $envFile
        Warn "$dir\.env criado a partir do exemplo: preencha os valores (senha do banco, chaves)."
    }
}

# ------------------------------------------------------------------ 5. pre-commit
Step "hook de pre-commit (detect-secrets)"
& $venvPy -m pre_commit install
Ok "hook instalado"

# ------------------------------------------------------------------ 6. ponte Antigravity -> Claude Code
Step "ponte MCP no Antigravity"
$bridge = Join-Path $Root "tools\collab\run_bridge.py"
$pyLauncher = (Get-Command py).Source
$configs = @(
    (Join-Path $env:USERPROFILE ".gemini\antigravity\mcp_config.json"),
    (Join-Path $env:USERPROFILE ".gemini\antigravity-ide\mcp_config.json")
) | Where-Object { Test-Path (Split-Path -Parent $_) }
if (-not $configs) {
    Warn "Antigravity não encontrado (~/.gemini/antigravity*). Abra o Antigravity uma vez e rode o script de novo."
}
foreach ($cfg in $configs) {
    $data = [ordered]@{ mcpServers = [ordered]@{} }
    if ((Test-Path $cfg) -and (Get-Item $cfg).Length -gt 0) {
        $parsed = Get-Content $cfg -Raw | ConvertFrom-Json
        foreach ($p in $parsed.PSObject.Properties) { $data[$p.Name] = $p.Value }
        if (-not $data.mcpServers) { $data.mcpServers = [ordered]@{} }
        Copy-Item $cfg "$cfg.bak" -Force
    }
    # preserva os outros servidores; só (re)escreve a entrada claude-code
    $servers = [ordered]@{}
    if ($data.mcpServers -is [System.Management.Automation.PSCustomObject]) {
        foreach ($p in $data.mcpServers.PSObject.Properties) { $servers[$p.Name] = $p.Value }
    }
    $servers["claude-code"] = [ordered]@{ command = $pyLauncher; args = @($bridge, "claude") }
    $data.mcpServers = $servers
    [IO.File]::WriteAllText($cfg, ($data | ConvertTo-Json -Depth 10), (New-Object Text.UTF8Encoding $false))
    Ok "claude-code registrado em $cfg"
}

# ------------------------------------------------------------------ 7. verificação
if (-not $SkipVerify) {
    Step "verificação"
    Push-Location (Join-Path $Root "backend")
    & $venvPy -m pytest -q
    if ($LASTEXITCODE -ne 0) { Pop-Location; throw "testes do backend falharam" }
    Pop-Location
    Push-Location (Join-Path $Root "frontend")
    npm run build
    if ($LASTEXITCODE -ne 0) { Pop-Location; throw "build do frontend falhou" }
    Pop-Location
    Ok "testes e build passaram"
}

Write-Host "`nPronto. Próximos passos:" -ForegroundColor Magenta
Write-Host "  1. gh auth login                      (GitHub, para PRs)"
Write-Host "  2. preencher backend\.env e frontend\.env"
Write-Host "  3. copiar os documentos locais (PRD, TRD, roadmap, segurança) para a raiz do repo"
Write-Host "  4. no Antigravity: rodar o handshake de .collab\PROTOCOL.md"
Write-Host "  5. no Claude Code: aprovar os servidores MCP do .mcp.json (antigravity, supabase)"
