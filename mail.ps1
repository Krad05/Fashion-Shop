$logDir=Join-Path $PSScriptRoot '..\Kiểm thử\Nhật ký'
if(!(Test-Path (Split-Path $logDir))){$logDir=Join-Path $PSScriptRoot 'logs'}
New-Item -ItemType Directory -Force -Path $logDir | Out-Null
$mail=(Get-ChildItem "$env:LOCALAPPDATA\Microsoft\WinGet\Packages\axllent.mailpit_*\mailpit.exe" | Select-Object -First 1).FullName
if(!(Test-Path $mail)){$mail=(Get-Command mailpit -ErrorAction SilentlyContinue).Source}
if(!$mail){Write-Warning "Install Mailpit with winget install axllent.mailpit";return}
if(!(Get-NetTCPConnection -LocalPort 8025 -State Listen -ErrorAction SilentlyContinue)){
 Start-Process $mail -WindowStyle Hidden -ArgumentList '--listen 127.0.0.1:8025 --smtp 127.0.0.1:1025 --max 100' -RedirectStandardError "$logDir\mail.log"
}

