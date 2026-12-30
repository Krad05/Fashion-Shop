$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
$env:NEXT_TELEMETRY_DISABLED=1
if(!(Test-Path node_modules)){npm.cmd ci}
if(!(Test-Path Api/obj/project.assets.json)){dotnet restore Api}
New-Item -ItemType Directory -Path Api/wwwroot/uploads -Force | Out-Null
.\db.ps1
.\mail.ps1
if(!(Get-NetTCPConnection -LocalPort 5088 -State Listen -ErrorAction SilentlyContinue)){
 dotnet build Api --no-restore
 if($LASTEXITCODE){throw 'Build failed'}
 .\serve-api.ps1
}
Write-Host 'Fashion Shop http://127.0.0.1:3000 | Swagger http://127.0.0.1:5088/swagger'
if(!(Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue)){
 node node_modules/next/dist/bin/next dev --webpack -H 127.0.0.1 -p 3000
} else {Write-Host 'Port 3000 is already in use.'}


