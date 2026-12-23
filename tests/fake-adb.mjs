#!/usr/bin/env node
// 模拟 adb，供测试使用
import fs from 'node:fs';
const a = process.argv.slice(2);
const env = process.env;
if (env.FAKE_LOG) fs.appendFileSync(env.FAKE_LOG, a.join(' ') + '\n');
const props = { 'ro.product.model': 'FakeTV', 'ro.product.brand': 'Test', 'ro.build.version.release': '9',
  'ro.build.version.sdk': env.FAKE_SDK || '28', 'ro.product.cpu.abilist': env.FAKE_ABIS || 'armeabi-v7a,armeabi',
  'ro.build.characteristics': 'tv' };
if (a[0] === 'version') console.log('Android Debug Bridge version 1.0.41');
else if (a[0] === 'devices') console.log('List of devices attached\n' + (env.FAKE_DEVICES || '192.168.1.23:5555\tdevice'));
else if (a[0] === 'connect') console.log('connected to ' + a[1]);
else if (a.includes('get-state')) console.log('device');
else if (a.includes('getprop')) console.log(props[a.at(-1)] || '');
else if (a.includes('install')) console.log(env.FAKE_INSTALL || 'Success');
else if (a.includes('uninstall')) console.log('Success');
