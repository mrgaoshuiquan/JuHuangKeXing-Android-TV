# 架构设计

## 组件
1. **AI / 自动化客户端**：Codex、Claude、Gemini、豆包、DeepSeek、WorkBuddy、Hermes、OpenClaw、千问、元宝、TRAE、Kimi、影刀 RPA、Coze 等。每个产品的接入方式独立验证。
2. **云端 MCP/API 网关**：暴露经认证的工具，例如搜索 APK、查看任务状态、查询本地助手在线状态。云端不直接访问家庭 LAN。
3. **Windows 本地助手**：主动建立出站认证连接，负责 ADB、APK 检查、用户确认和本地审计。
4. **Android TV**：只接受用户主动授权的 ADB 连接。

## 为什么需要 Windows 助手
云端 MCP 无法天然访问用户电脑的 localhost、家庭局域网或电视 ADB。Windows 助手需主动向云端建立安全出站通道或轮询任务；不得通过公网开放 ADB 端口解决。

## 统一工具模型
- search_apk：只读搜索
- inspect_apk：下载并检查元数据与哈希
- list_tv_devices：只读已授权设备清单
- check_compatibility：只读兼容性检查
- request_install：提交待确认安装任务
- request_uninstall：提交待确认卸载任务
- get_task_status：查询任务状态

所有写操作必须在 Windows 本地确认界面二次授权。平台适配器不能绕过本地策略。
