# 安装（会显示计划并请你确认）
param([string]$DeviceIp)
node "$PSScriptRoot\..\desktop\cli.mjs" install $DeviceIp
exit $LASTEXITCODE
