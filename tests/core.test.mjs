import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import * as core from '../desktop/lib/core.mjs';

const fake = path.join(core.ROOT, 'tests/fake-adb.mjs');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'jhkx-'));
// 测试不联网：清单地址指向本地内容
const dataUrl = (apks) => `data:application/json,${encodeURIComponent(JSON.stringify({ apks }))}`;
const env = { ...process.env, JHKX_MANIFEST_URL: dataUrl(core.manifest().apks), JHKX_ADB: fake, JHKX_HOME: path.join(tmp, 'jhkx'), HOME: tmp, USERPROFILE: tmp };
const cli = (args, extra = {}) => spawnSync(process.execPath, [path.join(core.ROOT, 'desktop/cli.mjs'), ...args], { env: { ...env, ...extra }, encoding: 'utf8' });
const posix = { skip: process.platform === 'win32' && '模拟 adb 需要类 Unix 系统' };

test('清单与 APK 文件一致', () => {
  for (const a of core.manifest().apks) {
    assert.equal(fs.statSync(path.join(core.ROOT, a.path)).size, a.size);
    assert.equal(core.sha256(path.join(core.ROOT, a.path)), a.sha256);
  }
});

test('按系统版本和架构选包', () => {
  const pick = (sdk, abis) => core.chooseApk({ sdk, abis, android: '' });
  assert.equal(pick(28, ['arm64-v8a', 'armeabi-v7a']).path.includes('Full-TV新电视64位'), true);
  assert.equal(pick(24, ['armeabi-v7a']).path.includes('老电视32位'), true);
  assert.equal(pick(23, ['armeabi-v7a']).path.includes('arm32'), true);
  assert.equal(pick(22, ['arm64-v8a']).path.includes('arm64.apk'), true);
  assert.throws(() => pick(19, ['armeabi-v7a']), /低于 5.0/);
  assert.throws(() => pick(28, ['x86']), /架构/);
  assert.throws(() => pick(NaN, ['arm64-v8a']), /系统版本/);
});

test('只接受局域网地址，只扫私有网段', () => {
  assert.equal(core.parseAddress('192.168.1.2'), '192.168.1.2:5555');
  for (const bad of ['8.8.8.8', 'tv.example.com', '192.168.1.2; rm', '']) assert.throws(() => core.parseAddress(bad));
  const hosts = core.lanHosts({ eth0: [{ family: 'IPv4', address: '192.168.5.10', internal: false }],
    wan: [{ family: 'IPv4', address: '8.8.4.4', internal: false }] });
  assert.equal(hosts.length, 253);
});

test('扫描能发现开放端口', async () => {
  const server = net.createServer().listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  assert.deepEqual(await core.scan({ hosts: ['127.0.0.1'], port: server.address().port }), ['127.0.0.1']);
  server.close();
});

test('采用远端新版，忽略旧版和不可信条目，离线用本地', async () => {
  const local = core.manifest().apks;
  const base = local[0];
  const run = async (url) => {
    process.env.JHKX_MANIFEST_URL = url;
    try { return await core.latestApks(); } finally { delete process.env.JHKX_MANIFEST_URL; }
  };
  const pick = (r) => r.apks.find((a) => a.package === base.package && a.abis[0] === base.abis[0]);
  const newer = { ...base, versionCode: base.versionCode + 1, path: 'APK/new.apk' };
  assert.equal(pick(await run(dataUrl([newer]))).path, 'APK/new.apk');
  for (const bad of [{ ...newer, certSha256: '0'.repeat(64) }, { ...newer, path: 'APK/../x.apk' },
    { ...newer, activity: 'a;reboot' }, { ...base, versionCode: base.versionCode - 1, path: 'APK/old.apk' }]) {
    assert.equal(pick(await run(dataUrl([bad]))).path, base.path);
  }
  assert.equal((await run('data:application/json,oops')).online, false);
});

test('未确认不安装', posix, () => {
  const log = path.join(tmp, 'log1');
  const r = cli(['install'], { FAKE_LOG: log });
  assert.equal(r.status, 1);
  assert.doesNotMatch(fs.readFileSync(log, 'utf8'), / install /);
});

test('确认后安装并启动', posix, () => {
  const log = path.join(tmp, 'log2');
  const r = cli(['install', '192.168.1.23', '--yes'], { FAKE_LOG: log });
  assert.equal(r.status, 0, r.stderr);
  const calls = fs.readFileSync(log, 'utf8');
  assert.match(calls, /install -r .*老电视32位\.apk/);
  assert.match(calls, /am start -n com\.jhkx\.android\.tv/);
});

test('多台设备要求选择；安装失败给出原因', posix, () => {
  assert.match(cli(['plan'], { FAKE_DEVICES: 'a\tdevice\nb\tdevice' }).stderr, /选一台/);
  assert.match(cli(['install', '--yes'], { FAKE_INSTALL: 'Failure [INSTALL_FAILED_INSUFFICIENT_STORAGE]' }).stderr, /空间不足/);
});

test('MCP 握手、列工具、拒绝错误 planId 和未同意扫描', posix, () => {
  const req = [
    { id: 1, method: 'initialize', params: {} }, { method: 'notifications/initialized' },
    { id: 2, method: 'tools/list' },
    { id: 3, method: 'tools/call', params: { name: 'install_app', arguments: { serial: '192.168.1.23:5555', plan_id: 'wrong' } } },
    { id: 4, method: 'tools/call', params: { name: 'scan_tvs', arguments: { user_consented: false } } },
  ].map((m) => JSON.stringify({ jsonrpc: '2.0', ...m })).join('\n') + '\n';
  const r = spawnSync(process.execPath, [path.join(core.ROOT, 'mcp-server/server.mjs')], { env, input: req, encoding: 'utf8' });
  const res = Object.fromEntries(r.stdout.trim().split('\n').map((l) => JSON.parse(l)).map((m) => [m.id, m.result]));
  assert.equal(res[2].tools.length, 7);
  assert.equal(res[3].isError, true);
  assert.equal(res[4].isError, true);
});

test('setup 保留原有配置，装好的副本能启动', () => {
  const cfg = path.join(tmp, '.workbuddy/mcp.json');
  fs.mkdirSync(path.dirname(cfg), { recursive: true });
  fs.writeFileSync(cfg, '{"mcpServers":{"other":{"command":"x"}}}');
  assert.equal(cli(['setup', 'workbuddy']).status, 0);
  const servers = JSON.parse(fs.readFileSync(cfg, 'utf8')).mcpServers;
  assert.deepEqual(Object.keys(servers), ['other', 'jhkx']);
  const r = spawnSync(servers.jhkx.command, servers.jhkx.args, { env, input: '{"jsonrpc":"2.0","id":1,"method":"ping"}\n', encoding: 'utf8' });
  assert.match(r.stdout, /"id":1/);
  assert.equal(cli(['setup', 'codex']).status, 0);
  assert.equal(cli(['setup', 'codex']).status, 0);
  assert.equal(fs.readFileSync(path.join(tmp, '.codex/config.toml'), 'utf8').split('[mcp_servers.jhkx]').length, 2);
});
