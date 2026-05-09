# Bambu Monitor - Windows 快速启动脚本
# 双击运行即可启动服务

$APP_DIR = Split-Path -Parent $MyInvocation.MyCommand.Path
$VENV_DIR = Join-Path $APP_DIR "venv"
$BACKEND_DIR = Join-Path $APP_DIR "backend"
$PORT = 8000

# 检查虚拟环境
if (-not (Test-Path $VENV_DIR)) {
    Write-Host "错误: 未找到虚拟环境，请先运行 deploy.ps1 部署" -ForegroundColor Red
    Read-Host "按回车退出"
    exit 1
}

$VENV_PYTHON = Join-Path $VENV_DIR "Scripts\python.exe"

# 启动服务
Write-Host "==============================================" -ForegroundColor Cyan
Write-Host "  Bambu Monitor 正在启动..." -ForegroundColor Cyan
Write-Host "==============================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "  访问地址: http://localhost:$PORT" -ForegroundColor Green
Write-Host "  网络访问: http://$(Get-NetIPAddress -AddressFamily IPv4 | Where-Object {$_.IPAddress -ne '127.0.0.1'} | Select-Object -First 1 -ExpandProperty IPAddress):$PORT" -ForegroundColor Green
Write-Host ""
Write-Host "  按 Ctrl+C 停止服务" -ForegroundColor Yellow
Write-Host ""

Set-Location $BACKEND_DIR
& $VENV_PYTHON -m uvicorn main:app --host 0.0.0.0 --port $PORT --reload
