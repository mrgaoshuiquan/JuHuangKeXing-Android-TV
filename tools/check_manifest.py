"""比较新旧 apks.json：签名变了、版本号变小、架构缺失就报错，避免朋友装不上。"""
import json, subprocess, sys

new = json.load(open('apks.json', encoding='utf-8'))['apks']
try:
    old = json.loads(subprocess.check_output(['git', 'show', 'HEAD:apks.json']))['apks']
except subprocess.CalledProcessError:
    old = []

errors = []
if not new:
    errors.append('APK 目录里没有安装包')
key = lambda a: (a['package'], tuple(a['abis']))
current = {key(a): a for a in new}
if len(current) != len(new):
    errors.append('同一包名和架构有多个 APK，请删掉旧文件')
for o in old:
    n = current.get(key(o))
    if n is None:
        errors.append(f"缺少 {o['package']} {o['abis']}（原文件 {o['path']}）")
        continue
    if n['certSha256'] != o['certSha256']:
        errors.append(f"{n['path']}：签名和上一版不同，电视上无法覆盖更新")
    if n['versionCode'] < o['versionCode']:
        errors.append(f"{n['path']}：versionCode {n['versionCode']} 小于上一版 {o['versionCode']}")
    elif n['versionCode'] == o['versionCode'] and n['sha256'] != o['sha256']:
        print(f"::warning::{n['path']} 内容变了但 versionCode 没变")
for e in errors:
    print(f'::error::{e}')
sys.exit(1 if errors else 0)
