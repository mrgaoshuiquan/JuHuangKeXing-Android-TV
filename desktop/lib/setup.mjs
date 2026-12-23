// 把 Skill 和 MCP 配置写进常见 AI 客户端。改配置前先备份。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ROOT, HOME, UserError } from './core.mjs';

const H = os.homedir();
const NAME = 'juhuang-android-tv-manager';

const appData = process.platform === 'win32' ? (process.env.APPDATA || path.join(H, 'AppData/Roaming'))
  : process.platform === 'darwin' ? path.join(H, 'Library/Application Support') : path.join(H, '.config');

export const CLIENTS = {
  codex: { skill: path.join(H, '.agents/skills'), toml: path.join(H, '.codex/config.toml') },
  'claude-code': { skill: path.join(H, '.claude/skills'), json: path.join(H, '.claude.json') },
  'claude-desktop': { json: path.join(appData, 'Claude/claude_desktop_config.json') },
  gemini: { json: path.join(H, '.gemini/settings.json') },
  workbuddy: { json: path.join(H, '.workbuddy/mcp.json') },
  kimi: { json: path.join(H, '.kimi-code/mcp.json') },
  openclaw: { skill: path.join(H, '.openclaw/skills') },
  hermes: { skill: path.join(H, '.hermes/skills') },
};

const APP = path.join(HOME, 'app');
export const serverEntry = () => ({ command: process.execPath, args: [path.join(APP, 'mcp-server', 'server.mjs')] });

function copyApp() {
  if (path.resolve(ROOT) === path.resolve(APP)) return;
  for (const item of ['desktop', 'mcp-server', 'apks.json', 'SKILL.md', 'package.json']) {
    fs.cpSync(path.join(ROOT, item), path.join(APP, item), { recursive: true });
  }
}

const backup = (f) => { if (fs.existsSync(f)) fs.copyFileSync(f, `${f}.jhkx-bak`); };

export function setup(client) {
  const c = CLIENTS[client];
  if (!c) throw new UserError(`支持的客户端：${Object.keys(CLIENTS).join(', ')}。其他工具见 adapters/README.md。`);
  copyApp();
  const done = [];
  if (c.skill) {
    const dir = path.join(c.skill, NAME);
    fs.mkdirSync(dir, { recursive: true });
    const cli = path.join(APP, 'desktop', 'cli.mjs');
    fs.writeFileSync(path.join(dir, 'SKILL.md'),
      fs.readFileSync(path.join(ROOT, 'SKILL.md'), 'utf8') + `\n## 本机路径\n\n命令行入口：\`node "${cli}"\`\n`);
    done.push(`Skill → ${dir}`);
  }
  if (c.json) {
    let cfg = {};
    if (fs.existsSync(c.json)) {
      try { cfg = JSON.parse(fs.readFileSync(c.json, 'utf8') || '{}'); }
      catch { throw new UserError(`${c.json} 不是合法 JSON，未改动。请手动添加 MCP 配置。`); }
    }
    backup(c.json);
    cfg.mcpServers = { ...cfg.mcpServers, jhkx: serverEntry() };
    fs.mkdirSync(path.dirname(c.json), { recursive: true });
    fs.writeFileSync(c.json, JSON.stringify(cfg, null, 2) + '\n');
    done.push(`MCP → ${c.json}`);
  }
  if (c.toml) {
    const old = fs.existsSync(c.toml) ? fs.readFileSync(c.toml, 'utf8') : '';
    if (old.includes('[mcp_servers.jhkx]')) done.push(`MCP 已存在 → ${c.toml}`);
    else {
      backup(c.toml);
      const e = serverEntry();
      fs.mkdirSync(path.dirname(c.toml), { recursive: true });
      // JSON 字符串转义与 TOML 基本字符串兼容
      fs.writeFileSync(c.toml, `${old}${old && !old.endsWith('\n') ? '\n' : ''}\n[mcp_servers.jhkx]\ncommand = ${JSON.stringify(e.command)}\nargs = ${JSON.stringify(e.args)}\ntool_timeout_sec = 900\n`);
      done.push(`MCP → ${c.toml}`);
    }
  }
  return done;
}
