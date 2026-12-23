#!/usr/bin/env node
// 本地 stdio MCP 服务（JSON-RPC，每行一条）。stdout 只输出协议消息。
import readline from 'node:readline';
import * as core from '../desktop/lib/core.mjs';

const S = (description) => ({ type: 'string', description });
const B = (description) => ({ type: 'boolean', description });
const obj = (properties, required = []) => ({ type: 'object', properties, required, additionalProperties: false });
const adbFor = (a) => core.requireAdb({ allowDownload: a.download_adb === true });
const DL = B('用户同意从 Google 官方下载 adb 时设为 true');

const TOOLS = {
  scan_tvs: {
    description: '扫描本机局域网的 5555 端口寻找电视。必须先问用户是否同意扫描。',
    inputSchema: obj({ user_consented: B('用户已同意扫描') }, ['user_consented']),
    run: async (a) => {
      if (a.user_consented !== true) throw new core.UserError('请先征得用户同意再扫描。');
      return { found: await core.scan() };
    },
  },
  connect_tv: {
    description: '连接电视。连接后电视会弹出授权框，需用户用遥控器点允许。',
    inputSchema: obj({ address: S('电视 IP，可带端口'), download_adb: DL }, ['address']),
    run: async (a) => ({ serial: await core.connect(await adbFor(a), a.address) }),
  },
  pair_tv: {
    description: 'Android 11+ 无线调试配对。',
    inputSchema: obj({ address: S('配对页面显示的 IP:端口'), code: S('6 位配对码'), download_adb: DL }, ['address', 'code']),
    run: async (a) => ({ result: await core.pair(await adbFor(a), a.address, a.code) }),
  },
  list_tvs: {
    description: '只读：列出已连接设备及系统版本、架构。',
    inputSchema: obj({ download_adb: DL }),
    run: async (a) => ({ devices: await core.listDevices(await adbFor(a)) }),
  },
  plan_install: {
    description: '只读：按电视系统和架构选包，返回计划和 planId。把 summary 原样给用户看并等待确认。',
    inputSchema: obj({ serial: S('设备序列号，只有一台时可省略'), download_adb: DL }),
    run: async (a) => {
      const p = await core.plan(await adbFor(a), a.serial);
      return { planId: p.planId, serial: p.device.serial, action: p.action, summary: p.summary };
    },
  },
  install_app: {
    description: '执行用户刚刚确认过的安装计划。用户没有明确同意前不得调用。',
    inputSchema: obj({ serial: S('设备序列号'), plan_id: S('plan_install 返回的 planId') }, ['serial', 'plan_id']),
    run: async (a) => core.install(await adbFor(a), { serial: a.serial, planId: a.plan_id }),
  },
  uninstall_app: {
    description: '卸载剧荒克星。会清除数据，须用户明确确认。',
    inputSchema: obj({ serial: S('设备序列号'), package_name: S('包名'), user_confirmed: B('用户已确认') }, ['package_name', 'user_confirmed']),
    run: async (a) => core.uninstall(await adbFor(a), { serial: a.serial, packageName: a.package_name, confirm: a.user_confirmed }),
  },
};

const send = (msg) => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...msg }) + '\n');

async function handle({ id, method, params = {} }) {
  if (id === undefined) return; // 通知
  if (method === 'initialize') {
    return send({ id, result: { protocolVersion: params.protocolVersion || '2025-03-26', capabilities: { tools: {} },
      serverInfo: { name: 'jhkx-tv', version: '0.2.0' },
      instructions: '帮用户把剧荒克星装到电视：连接(或经同意后扫描) → plan_install → 给用户确认 → install_app。' } });
  }
  if (method === 'ping') return send({ id, result: {} });
  if (method === 'tools/list') {
    return send({ id, result: { tools: Object.entries(TOOLS).map(([name, { description, inputSchema }]) => ({ name, description, inputSchema })) } });
  }
  if (method === 'tools/call') {
    const tool = Object.hasOwn(TOOLS, params.name) && TOOLS[params.name];
    if (!tool) return send({ id, error: { code: -32602, message: `未知工具 ${params.name}` } });
    try {
      const out = await tool.run(params.arguments || {});
      return send({ id, result: { content: [{ type: 'text', text: JSON.stringify(out, null, 2) }] } });
    } catch (e) {
      return send({ id, result: { isError: true, content: [{ type: 'text', text: e.message }] } });
    }
  }
  send({ id, error: { code: -32601, message: `不支持的方法 ${method}` } });
}

readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return;
  let msg;
  try { msg = JSON.parse(line); } catch { return send({ id: null, error: { code: -32700, message: 'Parse error' } }); }
  handle(msg);
});
