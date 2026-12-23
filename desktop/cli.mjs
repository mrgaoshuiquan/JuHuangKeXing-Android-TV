#!/usr/bin/env node
import readline from 'node:readline/promises';
import * as core from './lib/core.mjs';
import { setup, serverEntry, CLIENTS } from './lib/setup.mjs';

const HELP = `聚荒克星电视安装助手
  install [电视IP]            一步安装（会请你确认）
  scan                        扫描局域网里开着调试的设备（运行即表示同意扫描）
  connect <IP[:端口]>         连接电视
  pair <IP:端口> <6位配对码>  Android 11+ 无线调试配对
  devices                     查看已连接设备
  plan [序列号]               只生成安装计划
  apply <序列号> <planId>     用户确认后执行计划（给 AI / RPA 用）
  uninstall <包名> [序列号]   卸载
  setup <客户端>              写入 Skill/MCP：${Object.keys(CLIENTS).join(' | ')}
  mcp-config                  打印通用 MCP 配置
选项：--download-adb 允许下载 adb   --yes 已取得用户同意，跳过提问`;

const argv = process.argv.slice(2);
const flags = new Set(argv.filter((a) => a.startsWith('--')));
const [cmd, a1, a2] = argv.filter((a) => !a.startsWith('--'));
const yes = flags.has('--yes');

async function ask(question) {
  if (yes) return true;
  if (!process.stdin.isTTY) throw new core.UserError(`需要用户确认：${question}\n征得同意后加 --yes 重试。`);
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const answer = await rl.question(`${question} [y/N] `);
  rl.close();
  return /^(y|yes|是|好)$/i.test(answer.trim());
}

const adbFor = () => core.requireAdb({ allowDownload: flags.has('--download-adb') });
const show = (v) => console.log(typeof v === 'string' ? v : JSON.stringify(v, null, 2));

async function oneStep(ip) {
  let adb = await core.findAdb();
  if (!adb) {
    if (!flags.has('--download-adb') && !(await ask('电脑上没有 adb，从 Google 官方下载吗？'))) return;
    adb = await core.downloadAdb();
  }
  if (ip) await core.connect(adb, ip);
  else if (!(await core.listDevices(adb)).some((d) => d.state === 'device')) {
    if (!(await ask('要扫描本局域网寻找电视吗？'))) throw new core.UserError('请运行：install <电视IP>');
    const hosts = await core.scan();
    if (!hosts.length) throw new core.UserError('没扫到。请确认电视已开 ADB 调试，或直接提供电视 IP。');
    if (hosts.length > 1) throw new core.UserError(`扫到多台：${hosts.join('、')}\n请运行：install <要装的那台IP>`);
    await core.connect(adb, hosts[0]);
  }
  const p = await core.plan(adb, ip ? core.parseAddress(ip) : undefined);
  show(p.summary);
  if (await ask('确认安装到这台设备？')) show((await core.install(adb, { serial: p.device.serial, planId: p.planId })).message);
}

try {
  switch (cmd) {
    case 'install': await oneStep(a1); break;
    case 'scan': show(await core.scan()); break;
    case 'connect': show(await core.connect(await adbFor(), a1)); break;
    case 'pair': show(await core.pair(await adbFor(), a1, a2 || '')); break;
    case 'devices': show(await core.listDevices(await adbFor())); break;
    case 'plan': { const p = await core.plan(await adbFor(), a1); show(p.summary); show(`planId: ${p.planId}`); break; }
    case 'apply': show(await core.install(await adbFor(), { serial: a1, planId: a2 })); break;
    case 'uninstall':
      if (await ask(`确认卸载 ${a1}？应用数据会清除。`)) show(await core.uninstall(await adbFor(), { packageName: a1, serial: a2, confirm: true }));
      break;
    case 'setup': show(setup(a1).join('\n') + '\n完成。重启 AI 客户端后说：帮我把剧荒克星装到电视上'); break;
    case 'mcp-config': show({ mcpServers: { jhkx: serverEntry() } }); break;
    default: show(HELP); if (cmd && cmd !== 'help') process.exitCode = 1;
  }
} catch (e) {
  console.error(e instanceof core.UserError ? e.message : e);
  process.exitCode = 1;
}
