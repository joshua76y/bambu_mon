#!/bin/bash
# ==============================================================================
#  Bambu Monitor - 一键部署脚本（Linux / 树莓派 Raspbian）
#  用法:  sudo bash deploy.sh
# ==============================================================================

set -e

APP_NAME="bambu-monitor"
APP_DIR="$(cd "$(dirname "$0")" && pwd)"
BACKEND_DIR="$APP_DIR/backend"
FRONTEND_DIR="$APP_DIR/frontend"
SERVICE_USER="${SUDO_USER:-pi}"
SERVICE_NAME="bambu-monitor"
PORT=8000

echo "=============================================="
echo "  Bambu Monitor - 一键部署脚本"
echo "  目标目录: $APP_DIR"
echo "=============================================="

# ── 1. 检查系统环境 ──────────────────────────────────────────────────────────
echo ""
echo "[1/7] 检查系统环境..."

# Python 3.9+
PYTHON_CMD="python3"
if ! command -v $PYTHON_CMD &>/dev/null; then
    echo "  ✗ 未找到 python3，请先安装: sudo apt install python3 python3-venv python3-pip"
    exit 1
fi
PYTHON_VERSION=$($PYTHON_CMD --version 2>&1)
echo "  ✓ $PYTHON_VERSION"

# Node.js 18+
if ! command -v node &>/dev/null; then
    echo "  ✗ 未找到 node.js，正在安装 Node.js 18..."
    curl -fsSL https://deb.nodesource.com/setup_18.x | bash -
    sudo apt-get install -y nodejs
fi
NODE_VERSION=$(node --version)
echo "  ✓ Node.js $NODE_VERSION"

# npm
if ! command -v npm &>/dev/null; then
    echo "  ✗ 未找到 npm"
    exit 1
fi
echo "  ✓ npm $(npm --version)"

# ── 2. 创建 Python 虚拟环境 ───────────────────────────────────────────────────
echo ""
echo "[2/7] 配置 Python 虚拟环境..."

VENV_DIR="$APP_DIR/venv"
if [ ! -d "$VENV_DIR" ]; then
    $PYTHON_CMD -m venv "$VENV_DIR"
    echo "  ✓ 虚拟环境已创建: $VENV_DIR"
else
    echo "  ✓ 虚拟环境已存在"
fi

source "$VENV_DIR/bin/activate"
pip install --upgrade pip setuptools wheel > /dev/null 2>&1
echo "  ✓ pip 已升级"

# ── 3. 安装后端依赖 ───────────────────────────────────────────────────────────
echo ""
echo "[3/7] 安装后端依赖..."

pip install -r "$APP_DIR/requirements.txt" --quiet
echo "  ✓ 后端依赖安装完成"

# ── 4. 安装前端依赖并构建 ─────────────────────────────────────────────────────
echo ""
echo "[4/7] 安装前端依赖..."

cd "$FRONTEND_DIR"
if [ ! -d "node_modules" ]; then
    npm install --silent
    echo "  ✓ 前端依赖安装完成"
else
    echo "  ✓ 前端依赖已存在，跳过"
fi

echo ""
echo "[5/7] 构建前端生产版本..."

npm run build --silent 2>/dev/null
echo "  ✓ 前端构建完成: $FRONTEND_DIR/dist"

cd "$APP_DIR"

# ── 5. 创建配置目录 ───────────────────────────────────────────────────────────
echo ""
echo "[6/7] 初始化配置..."

CONFIG_DIR="$APP_DIR/config"
DATA_DIR="$APP_DIR/data"
mkdir -p "$CONFIG_DIR" "$DATA_DIR"

# 如果不存在配置文件，创建默认配置
CONFIG_FILE="$CONFIG_DIR/printers.json"
if [ ! -f "$CONFIG_FILE" ]; then
    cat > "$CONFIG_FILE" << 'JSONEOF'
{
  "printers": [],
  "notify": {
    "enabled": false,
    "type": "webhook",
    "webhook_url": ""
  }
}
JSONEOF
    echo "  ✓ 默认配置文件已创建: $CONFIG_FILE"
else
    echo "  ✓ 配置文件已存在"
fi

# ── 6. 创建 systemd 服务 ──────────────────────────────────────────────────────
echo ""
echo "[7/7] 配置系统服务..."

SERVICE_FILE="/etc/systemd/system/${SERVICE_NAME}.service"

if [ "$EUID" -eq 0 ]; then
    cat > "$SERVICE_FILE" << SERVICEEOF
[Unit]
Description=Bambu Monitor - 3D Printer Web Monitor
After=network.target

[Service]
Type=simple
User=$SERVICE_USER
WorkingDirectory=$BACKEND_DIR
ExecStart=$VENV_DIR/bin/python -m uvicorn main:app --host 0.0.0.0 --port $PORT
Restart=always
RestartSec=10
StandardOutput=journal
StandardError=journal

[Install]
WantedBy=multi-user.target
SERVICEEOF

    systemctl daemon-reload
    systemctl enable "$SERVICE_NAME" 2>/dev/null
    echo "  ✓ systemd 服务已创建: $SERVICE_FILE"
    echo ""
    echo "  启动服务:  sudo systemctl start $SERVICE_NAME"
    echo "  查看状态:  sudo systemctl status $SERVICE_NAME"
    echo "  查看日志:  sudo journalctl -u $SERVICE_NAME -f"
else
    echo "  ⚠ 非 root 用户，跳过 systemd 配置"
    echo "  如需创建服务，请使用:  sudo bash deploy.sh"
fi

# ── 完成 ─────────────────────────────────────────────────────────────────────
echo ""
echo "=============================================="
echo "  部署完成！"
echo "=============================================="
echo ""
echo "  访问地址:  http://$(hostname -I | awk '{print $1}'):$PORT"
echo "  或:        http://localhost:$PORT"
echo ""

if [ "$EUID" -eq 0 ]; then
    echo "  启动命令:  sudo systemctl start $SERVICE_NAME"
    echo ""
else
    echo "  启动命令:  source $VENV_DIR/bin/activate"
    echo "            cd $BACKEND_DIR"
    echo "            python -m uvicorn main:app --host 0.0.0.0 --port $PORT"
    echo ""
fi

echo "  添加打印机: 编辑 $CONFIG_FILE"
echo "  或访问 Web 界面 -> 设置 -> 添加打印机"
echo ""
