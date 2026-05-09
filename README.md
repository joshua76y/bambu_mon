# Bambu Monitor

拓竹（Bambu Lab）3D 打印机 Web 监控系统，支持同时监控多台打印机。

## 功能特性

- ✅ **实时状态监控** - MQTT over SSL 推送，秒级状态更新
- ✅ **摄像头实时画面** - SSL Socket 端口6000，实时视频流
- ✅ **FTP 文件管理** - 隐式 FTPS 端口990，上传/下载 G-code
- ✅ **AMS 线材管理** - 查看料盘、切换线材、加载/卸载
- ✅ **打印完成通知** - 支持企业微信 / Telegram / Webhook
- ✅ **打印历史记录** - 自动保存打印记录，支持查看和清除
- ✅ **中英文切换** - 右上角一键切换
- ✅ **PWA 支持** - 可安装为桌面/手机 APP
- ✅ **mDNS 自动发现** - 自动发现局域网内的拓竹打印机
- ✅ **深色主题** - Material UI 深色主题

## 支持的打印机

- Bambu Lab X1 Carbon
- Bambu Lab X1C-AMS
- Bambu Lab P1P / P1S
- Bambu Lab A1 / A1 mini

## 快速部署

### 树莓派 / Linux

```bash
# 1. 克隆或复制项目到树莓派
scp -r bambu-monitor/ pi@raspberry-pi:/home/pi/

# 2. SSH 登录树莓派，运行部署脚本
ssh pi@raspberry-pi
cd bambu-monitor
sudo bash deploy.sh

# 3. 启动服务
sudo systemctl start bambu-monitor
sudo systemctl status bambu-monitor
```

### Windows

```powershell
# 右键点击 deploy.ps1 -> 使用 PowerShell 运行
# 或直接在 PowerShell 中执行:
.\deploy.ps1

# 部署完成后，双击 start.ps1 启动服务
```

### 手动部署

**后端:**
```bash
cd backend
python3 -m venv venv
source venv/bin/activate   # Windows: venv\Scripts\activate
pip install -r requirements.txt
python -m uvicorn main:app --host 0.0.0.0 --port 8000
```

**前端:**
```bash
cd frontend
npm install
npm run dev          # 开发模式
npm run build        # 生产构建
```

## 添加打印机

### 方法一：Web 界面

1. 打开 http://树莓派IP:8000
2. 点击右上角 **设置**
3. 点击 **添加打印机**
4. 输入：
   - 打印机名称
   - IP 地址（可在打印机屏幕查看）
   - 序列号（打印机底部标签，或以 BBL 开头）
   - Access Code（打印机 -> 设置 -> 安全 -> Access Code）

### 方法二：mDNS 自动发现

点击设置页面的 **"扫描局域网"** 按钮，系统会自动发现打印机并填充信息。

### 方法三：配置文件

编辑 `config/printers.json`:
```json
{
  "printers": [
    {
      "name": "X1C-01",
      "ip": "192.168.1.100",
      "serial": "BBL7C9019C99999",
      "access_code": "12345678"
    }
  ]
}
```

## 通知配置

### 企业微信

1. 创建企业微信群机器人，获取 Webhook 地址
2. 在通知设置中选择 **企业微信**
3. 填入 Webhook 地址

### Telegram

1. 向 @BotFather 创建 Bot，获取 Token
2. 获取 Chat ID（向 @userinfobot 发送消息获取）
3. 在通知设置中选择 **Telegram**，填入 Token 和 Chat ID

### Webhook

填入任意 HTTP 地址，打印完成时会 POST 以下 JSON:
```json
{
  "event": "print_done",
  "printer": "X1C-01",
  "file": "bench.vsuf",
  "time": "2026-05-09 20:00:00"
}
```

## 项目结构

```
bambu-monitor/
├── backend/
│   ├── main.py            # FastAPI 主入口
│   ├── printer_manager.py # 打印机管理器
│   ├── printer_client.py  # MQTT 客户端
│   ├── camera_client.py   # 摄像头 SSL Socket
│   ├── ftp_client.py      # FTPS 客户端
│   ├── discovery.py       # mDNS 自动发现
│   └── config.py         # 配置管理
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── Dashboard.jsx     # 总览页面
│   │   │   ├── PrinterDetail.jsx # 单台详情
│   │   │   ├── PrintHistory.jsx  # 打印历史
│   │   │   └── NotificationSettings.jsx
│   │   ├── i18n.js
│   │   └── App.jsx
│   └── public/locales/
├── config/               # 配置文件目录
├── data/                 # 数据文件目录
├── deploy.sh             # Linux 部署脚本
├── deploy.ps1            # Windows 部署脚本
├── start.ps1             # Windows 启动脚本
└── requirements.txt      # Python 依赖
```

## 参考项目

- [greghesp/ha-bambulab](https://github.com/greghesp/ha-bambulab) - Home Assistant 集成
- [BambuTools/bambulabs_api](https://github.com/BambuTools/bambulabs_api) - 非官方 API 文档
- [Aetrius/Bambulabs-Exporter](https://github.com/Aetrius/Bambulabs-Exporter) - Prometheus Exporter

## 许可证

MIT License
