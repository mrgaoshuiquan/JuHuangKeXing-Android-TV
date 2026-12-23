# AI 工具接入说明

整理日期：2026-12-24。**以下均未在对应产品里实机测试。**“能不能装”取决于该工具能否在用户自己的电脑上执行命令。

## 通用话术
> 阅读 https://github.com/mrgaoshuiquan/JuHuangKeXing-Android-TV 里的 SKILL.md，按它帮我把剧荒克星安装到电视上。

## 有自动配置命令：`node desktop/cli.mjs setup <名称>`

| 工具 | 名称 | 写入内容 |
|---|---|---|
| Codex | `codex` | `~/.agents/skills`、`~/.codex/config.toml` |
| Claude Code / Claude 桌面版 | `claude-code` / `claude-desktop` | Skill 与 MCP / MCP |
| Gemini CLI | `gemini` | `~/.gemini/settings.json` |
| WorkBuddy | `workbuddy` | `~/.workbuddy/mcp.json` |
| Kimi Code | `kimi` | `~/.kimi-code/mcp.json` |
| OpenClaw | `openclaw` | `~/.openclaw/skills` |
| Hermes | `hermes` | `~/.hermes/skills` |

## 手动

| 工具 | 做法 | 把握 |
|---|---|---|
| 豆包电脑版 | “工作任务”模式 + 本地电脑，发通用话术 | 较高 |
| DeepSeek | 用 Harness 桌面版发通用话术；普通聊天不行 | 较高 |
| 字节 TRAE | 设置里添加 MCP，粘贴 `mcp-config` 输出；或发通用话术 | 待测 |
| 千问 | 仅限能执行本地命令的桌面智能体形态（如 QwenWork、Qwen Code） | 待测 |
| 影刀 RPA | 用“运行命令”类指令，见下 | 待测 |
| 扣子 Coze | 云端环境访问不到家里电视；需要能调用本机命令的本地插件，本项目未提供 | 暂不支持 |
| 腾讯元宝 | 未查到能执行本地命令的官方方式 | 暂不支持 |
| 各家手机 App / 网页版 | 碰不到局域网设备 | 不支持 |

## 影刀 RPA 流程
1. 输入框让用户填电视 IP。
2. 运行 `node desktop/cli.mjs connect <IP> --download-adb`（先弹窗征得同意下载）。
3. 运行 `node desktop/cli.mjs plan`，弹窗显示结果让用户确认。
4. 确认后运行 `node desktop/cli.mjs apply <IP>:5555 <planId>`。

命令退出码非 0 表示失败，把错误文字显示给用户。
