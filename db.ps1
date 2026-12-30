$logDir=Join-Path $PSScriptRoot '..\Kiểm thử\Nhật ký'
if(!(Test-Path (Split-Path $logDir))){$logDir=Join-Path $PSScriptRoot 'logs'}
New-Item -ItemType Directory -Force -Path $logDir | Out-Null
$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
if (!(Test-Path data)){New-Item -ItemType Directory data | Out-Null}
if (!(Get-NetTCPConnection -LocalPort 27028 -State Listen -ErrorAction SilentlyContinue)){
 Start-Process 'C:\Program Files\MongoDB\Server\9.0\bin\mongod.exe' -WindowStyle Hidden -ArgumentList "--dbpath data --port 27028 --bind_ip 127.0.0.1 --replSet fashion --logpath `"$logDir\mongo.log`" --logappend"
}
node init.cjs
if($LASTEXITCODE){throw 'MongoDB init failed'}

