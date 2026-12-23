# 剧荒克星 · Android TV 安装助手

让 AI 帮你把剧荒克星装到电视或电视盒子上。

## 小白只要这一句

打开一个**能在你电脑上执行命令**的 AI 工具，发给它：

> 阅读 https://github.com/mrgaoshuiquan/JuHuangKeXing-Android-TV 里的 SKILL.md，按它帮我把剧荒克星安装到电视上。

你只需要：
1. 电脑和电视连同一个路由器。
2. 电视：设置 → 关于 → 连点“版本号”7 次 → 开发者选项 → 打开“USB 调试 / 网络调试”。
3. 电视弹窗时用遥控器点“允许”。
4. AI 问“确认安装吗”时回答“确认”。

手机 App 和网页聊天版装不了，它们碰不到你家的电视。各工具怎么用见 [adapters/README.md](adapters/README.md)。

## 不用 AI

装好 [Node.js LTS](https://nodejs.org)，Windows 双击 `一键安装.cmd`；macOS / Linux 运行：

```bash
node desktop/cli.mjs install            # 或 install 192.168.1.23
```

## 长期接入 AI（可选）

```bash
node desktop/cli.mjs setup codex        # claude-code / claude-desktop / gemini / workbuddy / kimi / openclaw / hermes
```

之后对 AI 说“帮我把剧荒克星装到电视上”即可。其他支持 MCP 的工具运行 `node desktop/cli.mjs mcp-config`，把输出粘进它的 MCP 设置。
改动原配置前会生成 `.jhkx-bak` 备份。

## 安装包

| 电视系统 | 版本 | 包名 |
|---|---|---|
| Android 7.0+ | Full（64 位 / 32 位） | `com.jhkx.android.tv` |
| Android 5.0–6.0 | Lite（arm64 / arm32） | `com.jhkx.android5.tv` |

程序会自动挑选，并按 `apks.json` 校验 SHA-256。三星 Tizen、LG webOS、苹果电视不支持。

## 常见问题

| 现象 | 处理 |
|---|---|
| 扫不到电视 | 检查调试开关；别连访客 Wi-Fi；直接给 IP |
| 一直等待授权 | 看电视屏幕，点“一律允许” |
| Android 11+ 连不上 | 用无线调试配对：`pair IP:端口 配对码` |
| 下载失败 | 检查能否访问 GitHub 和 dl.google.com；也可下载整个仓库 ZIP 后离线安装 |
| 空间不足 | 删掉电视上不用的应用 |

## 维护

- 替换 APK 后运行 `python tools/update_manifest.py`，再运行 `npm test`，一起提交。
- 目录：`desktop/` 命令行与核心，`mcp-server/` MCP 服务，`scripts/` PowerShell 快捷脚本，`tests/` 测试。

本项目不绕过电视的调试授权和应用签名校验。
