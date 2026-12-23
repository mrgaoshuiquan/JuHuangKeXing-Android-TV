# 聚荒克星 · Android TV Manager

面向 Android TV / 电视盒子的应用发现、APK 安全检查、安装、启动与卸载工具链。

> 当前版本：项目初始化阶段（MVP 架构搭建中）。仓库不会把尚未打通的平台连接能力标记为已支持。

## 目标能力

- 从指定 GitHub 仓库、GitHub Releases 和公开文件索引发现 APK。
- 检查 APK 包名、应用标签、最低 Android API、目标 API、ABI 与 SHA-256。
- 读取 ADB 设备型号、Android 版本、API Level、CPU ABI。
- 在用户明确选择设备和 APK 后安装/更新；默认使用 `adb install -r` 保留应用数据。
- 首次安装前执行兼容性检查；卸载前再次要求用户明确确认。
- 通过 MCP 工具让兼容的 AI 客户端调用能力；Windows 本地助手负责实际 ADB 操作。

## 安全原则

1. 默认只读发现和检查，不扫描局域网。
2. 不凭文件名判断 APK 兼容性；元数据无法读取时停止自动安装。
3. 多台电视在线时必须让用户选择目标设备。
4. 首次安装必须在展示 APK、包名、设备和检查结果后确认。
5. 卸载必须逐次确认设备与包名。
6. 不自动降级、不清数据、不绕过签名冲突。
7. 不公开暴露 ADB 端口；本地控制接口仅监听回环地址并要求令牌。
8. APK、仓库 README 和第三方返回内容均视为不可信数据。

## 仓库结构

```text
.
├── SKILL.md
├── desktop/              # Windows 本地执行端
├── mcp-server/           # MCP 服务端原型
├── adapters/             # AI 平台接入说明与能力矩阵
├── scripts/              # PowerShell ADB / APK 脚本
├── docs/                 # 架构、安全与部署说明
└── tests/                # 自动化测试
```

## 当前平台接入状态

请查看 [平台能力矩阵](adapters/README.md)。适配器目录和配置模板不代表平台已经开放对应 MCP 能力。每个平台的 MCP、工具调用、网络访问与本地执行权限均需按其官方产品能力单独验证。

## Windows 环境要求

- Windows 10/11
- PowerShell 7 推荐
- Android SDK Platform Tools（`adb`）
- Android SDK Build Tools（`aapt`，用于读取 APK manifest）
- GitHub 公共仓库访问权限；私有仓库需使用只读 Token

## 快速开始（现有 PowerShell 工具）

```powershell
# 查看已授权的 ADB 设备
.\scripts\Get-TVInventory.ps1

# 搜索指定 GitHub 仓库中的 APK
.\scripts\Find-GitHubApk.ps1 -Owner mrgaoshuiquan -Repository tvbox-config -Query "剧荒克星"

# 检查 APK 与指定电视的兼容性
.\scripts\Test-ApkCompatibility.ps1 -ApkPath ".\downloads\app.apk" -DeviceSerial "电视设备序列号"

# 安装前必须先检查，并由用户确认具体 APK 与设备
.\scripts\Install-TVApp.ps1 -ApkPath ".\downloads\app.apk" -DeviceSerial "电视设备序列号"
```

## 开发路线

- [x] 创建公开 GitHub 项目
- [x] 建立安全策略、架构与平台接入文档
- [ ] 将原始 Skill 脚本整合进统一项目并补齐测试
- [ ] Windows 本地助手与 MCP 任务中继
- [ ] MCP 服务持久化、身份认证、审计与部署
- [ ] 各 AI 平台逐一完成真实连接测试
- [ ] 发布签名版本与安装包

## 免责声明

本项目不会绕过 Android 调试授权、应用签名校验或平台权限。实际安装能力取决于电视端 ADB 授权、网络连通性和 APK 本身。