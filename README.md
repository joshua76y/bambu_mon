# 🖨️ Bambu Monitor

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
![Python](https://img.shields.io/badge/Python-3.9+-green.svg)
![React](https://img.shields.io/badge/React-18-blue.svg)
![PWA](https://img.shields.io/badge/PWA-Ready-orange.svg)

拓竹（Bambu Lab）3D 打印机 Web 监控系统，支持同时监控多台打印机，部署在树莓派上即可局域网使用。

基于 [greghesp/ha-bambulab](https://github.com/greghesp/ha-bambulab)、[BambuTools/bambulabs_api](https://github.com/BambuTools/bambulabs_api)、[Aetrius/Bambulabs-Exporter](https://github.com/Aetrius/Bambulabs-Exporter) 三个开源项目的技术研究实现。

---

## ✨ 功能特性

| 功能 | 说明 |
|------|------|
| 🔴 实时状态监控 | MQTT over SSL（端口8883），秒级状态推送 |
| 📷 摄像头实时画面 | SSL Socket 端口6000，实时视频流 |
| 📁 FTP 文件管理 | 隐式 FTPS 端口990，上传/下载 G-code |
| 🎨 AMS 线材管理 | 查看料盘、切换线材、加载/卸载 |
| 🔔 打印完成通知 | 支持企业微信 / Telegram / Webhook |
| 📊 打印历史记录 | 自动保存打印记录，支持查看和清除 |
| 🌏 中英文切换 | 右上角一键切换，i18n 支持 |
| 📱 PWA 支持 | 可安装为桌面/手机 APP，Kiosk触屏模式 |
| ☁️ 拓竹云连接 | 通过云账号添加打印机，支持云MQTT |
| 🖥️ 5寸触屏Kiosk | 全屏触控模式，800x480适配，大按钮 |
| 🔍 mDNS 自动发现 | 自动发现局域网内的拓竹打印机 |
| 🌙 深色主题 | Material UI 深色主题，护眼 |

---

## 🖥️ 支持的打印机

- Bambu Lab X1 Carbon / X1C-AMS
- Bambu Lab P1P / P1S
- Bambu Lab A1 / A1 mini

---

## 🚀 快速部署

### 方式一：树莓派一键部署（推荐）

```bash
# 1. SSH 登录树莓派
ssh pi@树莓派IP

# 2. 下载项目
git clone https://github.com/joshua76y/bambu_mon.git
cd bambu_mon

# 3. 运行部署脚本（自动安装所有依赖 + 构建前端 + 配置开机自启）
sudo bash deploy.sh

# 4. 启动服务
sudo systemctl start bambu-monitor
sudo systemctl status bambu-monitor
```

部署完成后访问：`http://树莓派IP:8000`

### 方式二：Windows 部署

```powershell
# 右键点击 deploy.ps1 -> 使用 PowerShell 运行
# 或直接在 PowerShell 中执行：
.\deploy.ps1

# 部署完成后双击 start.ps1 启动服务
# 访问 http://localhost:8000
```

### 方式三：手动部署

**后端：**

```bash
cd backend
python3 -m venv venv
source venv/bin/activate   # Windows: venv\Scripts\activate
pip install -r requirements.txt
python -m uvicorn main:app --host 0.0.0.0 --port 8000
```

**前端：**

```bash
cd frontend
npm install
npm run build        # 生产构建，输出到 dist/
```

---

## ⚙️ 添加打印机

### 方法一：拓竹云添加（推荐）

通过 Bambu Lab 账号一键添加打印机，无需局域网扫描。

1. 打开 Web 界面 → **设置** → **拓竹云**
2. 输入 Bambu Lab 账号邮箱和密码
3. 如需验证码或2FA，按提示完成验证
4. 登录成功后，选择要添加的云端打印机
5. 点击 "添加到本地" 即可

> 云模式通过 `cn.mqtt.bambulab.com` / `us.mqtt.bambulab.com` 连接，
> 不需要打印机本地IP。但摄像头和FTP功能仅局域网模式可用。

### 方法二：Web 界面手动添加

1. 打开 `http://树莓派IP:8000`
2. 点击右上角 **设置** 图标
3. 点击 **添加打印机**
4. 填写：
   - **名称**：自定义，如 `X1C-01`
   - **IP 地址**：打印机屏幕 -> 设置 -> 网络 中查看
   - **序列号**：打印机底部标签，格式 `BBL7C9019C99999`
   - **Access Code**：打印机 -> 设置 -> 安全 -> Access Code

### 方法三：mDNS 自动发现

在设置页面点击 **"扫描局域网"**，系统自动发现打印机并填充信息。

### 方法四：配置文件

编辑 `config/config.json`：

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

---

## 5寸触屏 Kiosk 模式

适配树莓派 **5寸 HDMI 触摸屏（800x480）** 的全屏触控界面。

### 进入 Kiosk 模式

- **设置页面**：点击右上角 **设置** -> **Kiosk 模式** -> **启用**
- **URL 参数**：直接访问 `http://树莓派IP:8000/?kiosk=1`
- **PWA 安装**：从主屏幕启动自动进入（`start_url: /?kiosk=1`）

### Kiosk 界面布局

| 视图 | 说明 |
|------|------|
| 总览视图 | 2列网格，显示所有打印机状态、进度条、温度 |
| 详情视图 | 全屏控制：摄像头 + 状态信息 + 大按钮控制 |

### 退出

- 点击总览页右上角的退出按钮
- 访问 `http://树莓派IP:8000/?kiosk=0` 强制退出

### 触屏优化

- 按钮高度 >= 56px，适配手指触控
- 进度条 12-16px 高，温度数值 1.3rem
- 按钮带触感反馈
- PWA 全屏模式（无浏览器 chrome）

---

---

## 🔔 通知配置

### 企业微信

1. 企业微信电脑版 -> 群聊 -> 右上角 -> 添加群机器人
2. 复制 Webhook 地址（格式：`https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=...`）
3. 在通知设置中选择 **企业微信**，填入 Webhook 地址

### Telegram

1. 向 [@BotFather](https://t.me/BotFather) 发送 `/newbot` 创建 Bot，获取 Token
2. 向 [@userinfobot](https://t.me/userinfobot) 发送任意消息，获取 Chat ID
3. 在通知设置中选择 **Telegram**，填入 Token 和 Chat ID

### Webhook

填入任意 HTTP 地址，打印完成时发送 POST 请求，Body 格式：

```json
{
  "event": "print_done",
  "printer": "X1C-01",
  "file": "bench.vsuf",
  "time": "2026-05-09 20:00:00"
}
```

---

## 📁 项目结构

```
bambu-monitor/
├── backend/
│   ├── main.py              # FastAPI 主入口
│   ├── printer_manager.py   # 打印机管理器（管理所有打印机实例）
│   ├── printer_client.py    # MQTT 客户端（实时状态）
│   ├── camera_client.py     # 摄像头 SSL Socket 客户端
│   ├── ftp_client.py        # 隐式 FTPS 客户端
│   ├── discovery.py         # mDNS 自动发现
│   ├── config.py            # 配置管理
│   └── requirements.txt     # Python 依赖
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── Dashboard.jsx          # 总览页面
│   │   │   ├── PrinterDetail.jsx      # 单台打印机详情
│   │   │   ├── PrinterCard.jsx        # 打印机卡片
│   │   │   ├── ControlPanel.jsx      # 控制面板
│   │   │   ├── PrintHistory.jsx       # 打印历史
│   │   │   ├── NotificationSettings.jsx # 通知设置
│   │   │   └── ...
│   │   ├── i18n.js                    # 国际化配置
│   │   ├── App.jsx                    # 主应用
│   │   └── main.jsx                   # 入口
│   ├── public/locales/                # 翻译文件
│   │   ├── zh/translation.json
│   │   └── en/translation.json
│   └── vite.config.js                 # Vite + PWA 配置
├── config/                            # 配置文件目录
├── data/                              # 数据文件目录
├── deploy.sh                          # Linux/树莓派 部署脚本
├── deploy.ps1                         # Windows 部署脚本
├── start.ps1                          # Windows 快速启动脚本
├── requirements.txt                    # Python 依赖（根目录）
├── README.md
└── LICENSE                            # MIT License
```

---

## 🔧 技术栈

### 后端
- **Python 3.9+**
- **FastAPI** - Web 框架
- **paho-mqtt** - MQTT 客户端（拓竹打印机状态推送）
- **zeroconf** - mDNS 服务发现
- **requests** - HTTP 客户端（通知推送）
- **uvicorn** - ASGI 服务器

### 前端
- **React 18** + **Vite 5**
- **Material UI (MUI) 5** - UI 组件库
- **i18next** - 国际化
- **vite-plugin-pwa** - PWA 支持
- **qrcode.react** - 二维码生成

### 拓竹打印机通信协议
- **MQTT over SSL**（端口 8883）：实时状态推送，用户名 `bblp`，密码为 Access Code
- **SSL Socket**（端口 6000）：摄像头视频流，128 字节认证包
- **隐式 FTPS**（端口 990）：文件上传/下载
- **mDNS**（`_bambu._tcp.local.`）：打印机自动发现

---

## 📝 API 端点概览

| 端点 | 方法 | 说明 |
|------|------|------|
| `/api/printers` | GET/POST | 列出/添加打印机 |
| `/api/printers/{serial}` | GET/DELETE | 获取/删除打印机 |
| `/api/printers/{serial}/status` | GET | 获取打印机状态 |
| `/api/printers/{serial}/camera` | GET | 获取摄像头画面 |
| `/api/printers/{serial}/camera/start` | POST | 启动摄像头 |
| `/api/printers/{serial}/camera/stop` | POST | 停止摄像头 |
| `/api/printers/{serial}/upload` | POST | 上传 G-code 文件 |
| `/api/printers/{serial}/print` | POST | 开始打印 |
| `/api/printers/{serial}/pause` | POST | 暂停打印 |
| `/api/printers/{serial}/resume` | POST | 恢复打印 |
| `/api/printers/{serial}/stop` | POST | 停止打印 |
| `/api/printers/{serial}/ams` | GET | 获取 AMS 信息 |
| `/api/printers/{serial}/ams/filament` | POST | 设置线材 |
| `/api/printers/{serial}/notify` | GET/POST | 通知配置 |
| `/api/printers/{serial}/history` | GET/DELETE | 打印历史 |
| `/ws/{serial}` | WebSocket | 实时状态推送 |
| `/api/discover` | GET | mDNS 发现打印机 |

---

## 🙏 参考项目

本项目参考了以下开源项目的技术实现：

- [greghesp/ha-bambulab](https://github.com/greghesp/ha-bambulab) - Home Assistant 拓竹集成（MQTT 协议、mDNS 发现）
- [BambuTools/bambulabs_api](https://github.com/BambuTools/bambulabs_api) - 拓竹非官方 API 文档（摄像头协议、FTPS 协议）
- [Aetrius/Bambulabs-Exporter](https://github.com/Aetrius/Bambulabs-Exporter) - Prometheus Exporter（状态数据结构）

---

## 📄 License

[MIT License](LICENSE) - 自由使用、修改和分发。

---

## 💡 Tips

- 树莓派部署建议使用 **Raspberry Pi OS Lite**（无桌面版）以节省资源
- 6 台打印机同时监控，建议树莓派 **4B 4GB** 或以上
- 摄像头功能需要打印机固件 **v01.07.00.00** 或以上
- PWA 安装：浏览器访问 -> 地址栏右侧 -> "安装应用"
