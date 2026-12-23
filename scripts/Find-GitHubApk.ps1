# 列出本项目清单里的安装包（只使用本仓库，不去别处搜索）
param([string]$Query = "")
$m = Get-Content -Raw -Encoding UTF8 "$PSScriptRoot\..\apks.json" | ConvertFrom-Json
$m.apks | Where-Object { $_.path -like "*$Query*" } | Select-Object label, versionName, minSdk, abis, path, sha256 | Format-List
