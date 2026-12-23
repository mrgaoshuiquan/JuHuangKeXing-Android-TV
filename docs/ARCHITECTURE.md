# 架构

```
AI 工具 ──(Skill：命令行 / MCP：stdio)──> desktop/lib/core.mjs ──> adb ──(局域网)──> 电视
```

全部在用户电脑本地运行，没有云端服务，不需要账号和令牌。

- `apks.json`：安装包清单（包名、最低系统、架构、大小、SHA-256、签名指纹）。
- `desktop/`：命令行与核心逻辑。
- `mcp-server/`：7 个工具：scan_tvs、connect_tv、pair_tv、list_tvs、plan_install、install_app、uninstall_app。
- 写操作分两步：plan 返回 planId，install 校验 planId 与当前设备、安装包一致。

限制：planId 能防止装错设备或装错包，但无法证明“用户本人”点过确认；这依赖 AI 客户端的工具审批弹窗，请不要设为自动批准。

云端网关 / 远程任务中继为后续设想，尚未实现。
