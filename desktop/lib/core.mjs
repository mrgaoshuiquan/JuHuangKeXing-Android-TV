// 聚荒克星安装核心：CLI 与 MCP 共用。零第三方依赖。
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const HOME = process.env.JHKX_HOME || path.join(os.homedir(), '.jhkx');
export const manifest = () => JSON.parse(fs.readFileSync(path.join(ROOT, 'apks.json'), 'utf8'));

export class UserError extends Error {}

const rawBase = () => {
  const m = manifest();
  return process.env.JHKX_APK_BASE || `https://raw.githubusercontent.com/${m.repository}/${m.branch}`;
};

// 远端条目只接受：已知包名、相同签名、APK/ 下的路径、不含可注入 adb shell 的字符
function trusted(a, local) {
  return local.some((l) => l.package === a?.package && l.certSha256 === a.certSha256)
    && typeof a.path === 'string' && a.path.startsWith('APK/') && !a.path.split(/[\\/]/).includes('..')
    && /^[0-9a-f]{64}$/.test(a.sha256) && /^[\w.]+$/.test(a.activity)
    && Number.isInteger(a.versionCode) && Number.isInteger(a.minSdk) && Array.isArray(a.abis);
}

/** 安装前取仓库里最新的清单，避免旧副本去下载已改名的安装包。取不到就用本地的。 */
export async function latestApks() {
  const local = manifest().apks;
  try {
    const url = process.env.JHKX_MANIFEST_URL || `${rawBase()}/apks.json`;
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const remote = (await res.json()).apks.filter((a) => trusted(a, local));
    if (!remote.length) throw new Error('远端清单无可用条目');
    const key = (a) => `${a.package}|${a.abis.join(',')}`;
    const merged = new Map(local.map((a) => [key(a), a]));
    for (const a of remote) {
      // 版本号不低于本地的才采用，绝不回退
      if (!(merged.get(key(a))?.versionCode > a.versionCode)) merged.set(key(a), a);
    }
    return { apks: [...merged.values()], online: true };
  } catch {
    return { apks: local, online: false };
  }
}

function run(file, args, timeout = 60000) {
  return new Promise((resolve) => {
    execFile(file, args, { timeout, maxBuffer: 8 << 20, windowsHide: true }, (err, stdout, stderr) => {
      resolve({ ok: !err, out: `${stdout}${stderr}`.trim() || (err ? err.message : '') });
    });
  });
}

// ---------- adb ----------
const EXE = process.platform === 'win32' ? 'adb.exe' : 'adb';

export async function findAdb() {
  const sdk = [process.env.ANDROID_HOME, process.env.ANDROID_SDK_ROOT,
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Android', 'Sdk'),
    path.join(os.homedir(), 'Library/Android/sdk'), path.join(os.homedir(), 'Android/Sdk')];
  const candidates = [process.env.JHKX_ADB, path.join(HOME, 'platform-tools', EXE),
    ...sdk.filter(Boolean).map((d) => path.join(d, 'platform-tools', EXE)), 'adb'].filter(Boolean);
  for (const c of candidates) if ((await run(c, ['version'], 15000)).ok) return c;
  return null;
}

export async function downloadAdb() {
  const name = { win32: 'windows', darwin: 'darwin', linux: 'linux' }[process.platform];
  if (!name) throw new UserError('当前系统无法自动下载 adb，请手动安装 Android Platform Tools。');
  const url = `https://dl.google.com/android/repository/platform-tools-latest-${name}.zip`;
  fs.mkdirSync(HOME, { recursive: true });
  const zip = path.join(HOME, 'platform-tools.zip');
  await download(url, zip);
  const r = process.platform === 'win32'
    ? await run(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe'), ['-xf', zip, '-C', HOME], 180000)
    : await run('unzip', ['-oq', zip, '-d', HOME], 180000);
  fs.rmSync(zip, { force: true });
  if (!r.ok) throw new UserError(`解压 adb 失败：${r.out}`);
  return findAdb();
}

export async function requireAdb({ allowDownload = false } = {}) {
  const adb = await findAdb() || (allowDownload ? await downloadAdb() : null);
  if (!adb) throw new UserError('电脑上没有 adb。征得用户同意后，带上 download_adb（命令行为 --download-adb）重试，会从 Google 官方地址下载。');
  return adb;
}

// ---------- 网络 ----------
async function download(url, dest) {
  let res;
  try { res = await fetch(url, { signal: AbortSignal.timeout(15 * 60000) }); }
  catch (e) { throw new UserError(`下载失败（网络不通？可设置代理或手动下载）：${url}\n${e.cause?.message || e.message}`); }
  if (res.status === 404) {
    throw new UserError(`下载失败 HTTP 404：${url}\n仓库里的安装包可能刚换了版本。请过几分钟重新生成安装计划，并让用户重新确认；不要改装旧版本。`);
  }
  if (!res.ok) throw new UserError(`下载失败 HTTP ${res.status}：${url}`);
  const tmp = `${dest}.part`;
  fs.writeFileSync(tmp, Buffer.from(await res.arrayBuffer()));
  fs.renameSync(tmp, dest);
}

export const sha256 = (file) => createHash('sha256').update(fs.readFileSync(file)).digest('hex');

export function apkUrl(apk) {
  return `${rawBase()}/${apk.path.split('/').map(encodeURIComponent).join('/')}`;
}

/** 取得并校验 APK：优先本地仓库/缓存，否则下载。校验不过绝不返回。 */
export async function fetchApk(apk) {
  const local = path.join(ROOT, apk.path);
  const cache = path.join(HOME, 'cache', `${apk.sha256}.apk`);
  for (const f of [local, cache]) if (fs.existsSync(f) && sha256(f) === apk.sha256) return f;
  fs.mkdirSync(path.dirname(cache), { recursive: true });
  await download(apkUrl(apk), cache);
  if (sha256(cache) !== apk.sha256) {
    fs.rmSync(cache, { force: true });
    throw new UserError('下载的安装包与清单哈希不一致，已删除。可能是网络被劫持，或仓库更新了 APK 但没更新 apks.json。');
  }
  return cache;
}

// ---------- 发现电视 ----------
export function lanHosts(interfaces = os.networkInterfaces()) {
  const hosts = new Set();
  for (const [name, list] of Object.entries(interfaces)) {
    if (/vmware|virtualbox|vethernet|docker|wsl|tun|tap|utun|br-|veth/i.test(name)) continue;
    for (const a of list || []) {
      if (a.internal || !(a.family === 'IPv4' || a.family === 4)) continue;
      if (!isPrivate(a.address)) continue;
      const prefix = a.address.split('.').slice(0, 3).join('.');
      for (let i = 1; i < 255; i++) if (`${prefix}.${i}` !== a.address) hosts.add(`${prefix}.${i}`);
    }
  }
  return [...hosts];
}

export function isPrivate(ip) {
  return net.isIPv4(ip) && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip);
}

function probe(host, port, timeout) {
  return new Promise((resolve) => {
    const s = net.connect({ host, port });
    const done = (v) => { s.destroy(); resolve(v); };
    s.setTimeout(timeout, () => done(false));
    s.once('connect', () => done(true));
    s.once('error', () => done(false));
  });
}

/** 只扫本机所在的私有 /24 网段的 5555 端口。调用前必须已征得用户同意。 */
export async function scan({ hosts = lanHosts(), port = 5555, timeout = 600 } = {}) {
  const found = [];
  let i = 0;
  await Promise.all(Array.from({ length: 64 }, async () => {
    while (i < hosts.length) {
      const h = hosts[i++];
      if (await probe(h, port, timeout)) found.push(h);
    }
  }));
  return found.sort();
}

export function parseAddress(input) {
  const m = /^(\d+\.\d+\.\d+\.\d+)(?::(\d{1,5}))?$/.exec(String(input).trim());
  if (!m || !isPrivate(m[1])) throw new UserError(`“${input}”不是局域网 IP。示例：192.168.1.23`);
  return `${m[1]}:${m[2] || 5555}`;
}

export async function connect(adb, address) {
  const serial = parseAddress(address);
  const r = await run(adb, ['connect', serial], 20000);
  const state = await run(adb, ['-s', serial, 'get-state'], 15000);
  if (state.ok && state.out === 'device') return serial;
  if (/unauthorized|authenticat/i.test(r.out + state.out)) {
    throw new UserError('电视正在等待授权：请用遥控器在弹窗里勾选“一律允许”并点“确定”，然后重试。');
  }
  throw new UserError(`连不上 ${serial}。请确认电视已开启 ADB 调试，且与电脑在同一网络。\n${r.out}`);
}

export async function pair(adb, address, code) {
  if (!/^\d{6}$/.test(code)) throw new UserError('配对码应为 6 位数字。');
  if (!/:\d+$/.test(String(address))) throw new UserError('配对地址要带端口，照电视“使用配对码配对”页面显示的填。');
  const r = await run(adb, ['pair', parseAddress(address), code], 30000);
  if (!/success/i.test(r.out)) throw new UserError(`配对失败：${r.out}`);
  return r.out;
}

// ---------- 设备与选包 ----------
export async function listDevices(adb) {
  const r = await run(adb, ['devices'], 30000);
  const rows = r.out.split(/\r?\n/).map((l) => l.trim().split(/\s+/)).filter((p) => p.length === 2);
  return Promise.all(rows.map(async ([serial, state]) =>
    state === 'device' ? deviceInfo(adb, serial) : { serial, state }));
}

export async function deviceInfo(adb, serial) {
  const prop = async (k) => (await run(adb, ['-s', serial, 'shell', 'getprop', k], 15000)).out;
  const [model, brand, release, sdk, abilist, abi, chars] = await Promise.all(
    ['ro.product.model', 'ro.product.brand', 'ro.build.version.release', 'ro.build.version.sdk',
      'ro.product.cpu.abilist', 'ro.product.cpu.abi', 'ro.build.characteristics'].map(prop));
  return { serial, state: 'device', brand, model, android: release, sdk: Number(sdk),
    abis: (abilist || abi).split(',').filter(Boolean), looksLikeTv: /tv|box/i.test(chars) };
}

export function chooseApk(device, apks = manifest().apks) {
  if (!Number.isInteger(device.sdk) || device.sdk <= 0) throw new UserError('读不到电视的系统版本，停止安装。');
  if (device.sdk < 21) throw new UserError(`电视是 Android ${device.android}，低于 5.0，没有可用的安装包。`);
  // abilist 按电视的优先顺序排列；优先最高 minSdk（即完整版）
  for (const abi of device.abis) {
    const hit = apks.filter((a) => a.abis.includes(abi) && a.minSdk <= device.sdk)
      .sort((a, b) => b.minSdk - a.minSdk)[0];
    if (hit) return hit;
  }
  throw new UserError(`没有适配 CPU 架构 ${device.abis.join(',') || '未知'} 的安装包。`);
}

export async function installedVersion(adb, serial, pkg) {
  const r = await run(adb, ['-s', serial, 'shell', 'dumpsys', 'package', pkg], 30000);
  const m = /versionCode=(\d+)/.exec(r.out);
  return m ? Number(m[1]) : null;
}

async function pickDevice(adb, serial) {
  const all = await listDevices(adb);
  if (serial) {
    const want = all.find((d) => d.serial === serial || d.serial === `${serial}:5555`);
    if (!want) throw new UserError(`没有找到设备 ${serial}，请先连接。`);
    if (want.state !== 'device') throw new UserError(`设备 ${serial} 状态为 ${want.state}，请在电视上点“允许调试”。`);
    return want;
  }
  const ready = all.filter((d) => d.state === 'device');
  if (!ready.length) throw new UserError('还没有连上电视。请提供电视 IP，或征得用户同意后扫描局域网。');
  if (ready.length > 1) {
    throw new UserError('发现多台设备，请让用户选一台：\n' + ready.map((d) => `  ${d.serial}  ${d.brand} ${d.model}（Android ${d.android}）`).join('\n'));
  }
  return ready[0];
}

const planId = (serial, apk) => createHash('sha256').update(`${serial}|${apk.sha256}`).digest('hex').slice(0, 12);

/** 只读：生成给用户确认的安装计划。 */
export async function plan(adb, serial) {
  const device = await pickDevice(adb, serial);
  const { apks, online } = await latestApks();
  const apk = chooseApk(device, apks);
  const current = await installedVersion(adb, device.serial, apk.package);
  const action = current === null ? '安装' : current < apk.versionCode ? '更新' : current === apk.versionCode ? '重新安装' : '不可降级';
  return { planId: planId(device.serial, apk), device, apk, installedVersionCode: current, action,
    summary: `${action} ${apk.label} ${apk.versionName}（${apk.package}）\n到 ${device.brand} ${device.model} [${device.serial}]，Android ${device.android}，${device.abis[0]}\n文件：${apk.path}\n来源：${apkUrl(apk)}\nSHA-256：${apk.sha256}${device.looksLikeTv ? '' : '\n注意：这台设备看起来不像电视，请确认没选错。'}${online ? '' : '\n注意：没能联网检查最新版本，这里用的是本地清单，可能不是最新版。'}` };
}

const HINTS = {
  INSTALL_FAILED_UPDATE_INCOMPATIBLE: '电视上的同名应用签名不同。需要用户同意卸载旧版（会丢失数据）后再装。',
  INSTALL_FAILED_VERSION_DOWNGRADE: '电视上的版本更新，不做降级。',
  INSTALL_FAILED_INSUFFICIENT_STORAGE: '电视存储空间不足，请先删几个不用的应用。',
  INSTALL_FAILED_NO_MATCHING_ABIS: 'CPU 架构不匹配。',
  INSTALL_FAILED_USER_RESTRICTED: '电视系统禁止安装，请在开发者选项里允许“通过 USB 安装”或“未知来源”。',
};

export async function launch(adb, serial, apk) {
  const r = await run(adb, ['-s', serial, 'shell', 'am', 'start', '-n', `${apk.package}/${apk.activity}`], 30000);
  return r.ok && !/^Error/m.test(r.out);
}

/** 写操作：必须带上 plan() 返回、且用户确认过的 planId。 */
export async function install(adb, { serial, planId: confirmed }) {
  if (!confirmed) throw new UserError('缺少 planId。先生成安装计划并让用户确认。');
  const p = await plan(adb, serial);
  if (p.planId !== confirmed) throw new UserError('设备或安装包与确认时不一致，请重新生成计划并确认。');
  if (p.action === '不可降级') throw new UserError(HINTS.INSTALL_FAILED_VERSION_DOWNGRADE);
  const file = await fetchApk(p.apk);
  const r = await run(adb, ['-s', p.device.serial, 'install', '-r', file], 10 * 60000);
  if (!r.ok || !/Success/.test(r.out)) {
    const key = Object.keys(HINTS).find((k) => r.out.includes(k));
    throw new UserError(`安装失败：${key ? HINTS[key] : ''}\n${r.out}`);
  }
  const launched = await launch(adb, p.device.serial, p.apk);
  return { ok: true, launched, message: `${p.apk.label} 已装到 ${p.device.model}。${launched ? '已在电视上启动。' : '请在电视“应用”列表里打开。'}建议现在关闭电视的 ADB 调试。` };
}

export async function uninstall(adb, { serial, packageName, confirm }) {
  const allowed = new Set(manifest().apks.map((a) => a.package));
  if (!allowed.has(packageName)) throw new UserError(`只允许卸载本项目的应用：${[...allowed].join(', ')}`);
  if (confirm !== true) throw new UserError(`卸载会清除应用数据。请让用户确认后再执行：${packageName}`);
  const device = await pickDevice(adb, serial);
  const r = await run(adb, ['-s', device.serial, 'uninstall', packageName], 120000);
  if (!/Success/.test(r.out)) throw new UserError(`卸载失败：${r.out}`);
  return { ok: true, message: `已从 ${device.model} 卸载 ${packageName}` };
}
