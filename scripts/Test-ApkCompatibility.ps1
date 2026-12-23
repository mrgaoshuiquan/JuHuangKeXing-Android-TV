# 生成安装计划（只读）：自动挑选适配这台电视的安装包
param([string]$DeviceSerial)
node "$PSScriptRoot\..\desktop\cli.mjs" plan $DeviceSerial
exit $LASTEXITCODE
