$logDir=Join-Path $PSScriptRoot '..\Kiểm thử\Nhật ký'
if(!(Test-Path (Split-Path $logDir))){$logDir=Join-Path $PSScriptRoot 'logs'}
New-Item -ItemType Directory -Force -Path $logDir | Out-Null
$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
$backend=Start-Process dotnet -ArgumentList 'bin/Debug/net9.0/Api.dll' -WorkingDirectory "$PWD\Api" -WindowStyle Hidden -RedirectStandardOutput "$logDir\api.log" -RedirectStandardError "$logDir\api-err.log" -PassThru
$backend.Id | Set-Content data/backend.pid
for($i=0;$i -lt 30;$i++){
 if($backend.HasExited){throw 'API stopped. See api-err.log'}
 try{
  $null=Invoke-RestMethod http://127.0.0.1:5088/api/products -TimeoutSec 4
  return
 } catch {Start-Sleep -Milliseconds 500}
}
throw 'API unavailable'

