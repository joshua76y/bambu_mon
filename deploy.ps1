# Bambu Monitor - Windows 部署脚本（PowerShell）
# 用法: 右键 -> 以 PowerShell 运行，或在 PowerShell 中执行:
#   .\deploy.ps1

$ErrorActionPreference = "Stop"

$APP_DIR = Split-Path -Parent $MyInvocation.MyCommand.Path
$BACKEND_DIR = Join-Path $APP_DIR "backend"
$FRONTEND_DIR = Join-Path $APP_DIR "frontend"
$PORT = 8000

Write-Host "==============================================" -ForegroundColor Cyan
Write-Host "  Bambu Monitor - Windows 部署脚本" -ForegroundColor Cyan
Write-Host "  目录: $APP_DIR" -ForegroundColor Cyan
Write-Host "==============================================" -ForegroundColor Cyan
Write-Host ""

# ── 1. 检查 Python ───────────────────────────────────────────────────────────
Write-Host "[1/6] 检查 Python..." -ForegroundColor Yellow
$ PYTHON_CMD = "python"
if (-not (Get-Command $PYTHON_CMD -ErrorAction SilentlyContinue)) {
    $PYTHON_CMD = "python3"
}
if (-not (Get-Command $PYTHON_CMD -ErrorAction SilentlyContinue)) {
    Write-Host "  ✗ 未找到 Python，请先安装 Python 3.9+" -ForegroundColor Red
    Write-Host "    下载: https://www.python.org/downloads/" -ForegroundColor Yellow
    Read-Host "按回车退出"
    exit 1
}
$PYTHON_VERSION = & $PYTHON_CMD --version 2>&1
Write-Host "  ✓ $PYTHON_VERSION" -ForegroundColor Green

# ── 2. 检查 Node.js ─────────────────────────────────────────────────────────
Write-Host ""
Write-Host "[2/6] 检查 Node.js..." -ForegroundColor Yellow
if (-not (Get-Command "node" -ErrorAction SilentlyContinue)) {
    Write-Host "  ✗ 未找到 Node.js，请先安装 Node.js 18+" -ForegroundColor Red
    Write-Host "    下载: https://nodejs.org/" -ForegroundColor Yellow
    Read-Host "按回车退出"
    exit 1
}
$NODE_VERSION = node --version
Write-Host "  ✓ Node.js $NODE_VERSION" -ForegroundColor Green

# ── 3. 创建虚拟环境 ─────────────────────────────────────────────────────────
Write-Host ""
Write-Host "[3/6] 配置 Python 虚拟环境..." -ForegroundColor Yellow
$VENV_DIR = Join-Path $APP_DIR "venv"
if (-not (Test-Path $VENV_DIR)) {
    & $PYTHON_CMD -m venv $VENV_DIR
    Write-Host "  ✓ 虚拟环境已创建" -ForegroundColor Green
} else {
    Write-Host "  ✓ 虚拟环境已存在" -ForegroundColor Green
}

$VENV_PYTHON = Join-Path $VENV_DIR "Scripts\python.exe"
$VENV_PIP = Join-Path $VENV_DIR "Scripts\pip.exe"

# 升级 pip
& $VENV_PIP install --upgrade pip setuptools wheel | Out-Null
Write-Host "  ✓ pip 已升级" -ForegroundColor Green

# ── 4. 安装后端依赖 ───────────────────────────────────────────────────────────
Write-Host ""
Write-Host "[4/6] 安装后端依赖..." -ForegroundColor Yellow
$REQ_FILE = Join-Path $APP_DIR "requirements.txt"
& $VENV_PIP install -r $REQ_FILE --quiet
Write-Host "  ✓ 后端依赖安装完成" -ForegroundColor Green

# ── 5. 安装前端依赖并构建 ─────────────────────────────────────────────────────
Write-Host ""
Write-Host "[5/6] 安装前端依赖..." -ForegroundColor Yellow
Set-Location $FRONTEND_DIR
if (-not (Test-Path "node_modules")) {
    npm install --silent
    Write-Host "  ✓ 前端依赖安装完成" -ForegroundColor Green
} else {
    Write-Host "  ✓ 前端依赖已存在，跳过" -ForegroundColor Green
}

Write-Host ""
Write-Host "构建前端生产版本..." -ForegroundColor Yellow
npm run build --silent 2>$null
Write-Host "  ✓ 前端构建完成: $FRONTEND_DIR\dist" -ForegroundColor Green

Set-Location $APP_DIR

# ── 6. 创建配置 ──────────────────────────────────────────────────────────────
Write-Host ""
Write-Host "[6/6] 初始化配置..." -ForegroundColor Yellow
$CONFIG_DIR = Join-Path $APP_DIR "config"
$DATA_DIR = Join-Path $APP_DIR "data"
New-Item -ItemType Directory -Force -Path $CONFIG_DIR, $DATA_DIR | Out-Null

$CONFIG_FILE = Join-Path $CONFIG_DIR "printers.json"
if (-not (Test-Path $CONFIG_FILE)) {
    $DEFAULT_CONFIG = @{
        printers = @()
        notify = @{
            enabled = $false
            type = "webhook"
            webhook_url = ""
        }
    } | ConvertTo-Json -Depth 3
    Set-Content -Path $CONFIG_FILE -Value $DEFAULT_CONFIG -Encoding UTF8
    Write-Host "  ✓ 默认配置文件已创建" -ForegroundColor Green
} else {
    Write-Host "  ✓ 配置文件已存在" -ForegroundColor Green
}

# ── 完成 ─────────────────────────────────────────────────────────────────────
Write-Host ""
Write-Host "==============================================" -ForegroundColor Cyan
Write-Host "  部署完成！" -ForegroundColor Cyan
Write-Host "==============================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "  启动方式 1 - 直接运行:" -ForegroundColor Yellow
Write-Host "    $VENV_PYTHON -m uvicorn main:app --host 0.0.0.0 --port $PORT"
Write-Host "    工作目录: $BACKEND_DIR"
Write-Host ""
Write-Host "  启动方式 2 - 使用启动脚本:" -ForegroundColor Yellow
Write-Host "    双击运行: start.ps1"
Write-Host ""
Write-Host "  访问地址: http://localhost:$PORT" -ForegroundColor Green
Write-Host ""

Read-Host "按回车退出"
