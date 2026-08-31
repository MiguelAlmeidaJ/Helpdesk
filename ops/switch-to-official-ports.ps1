$ErrorActionPreference = 'Stop'

$projectRoot = 'C:\Users\administrator2\Desktop\projeto-allterus-monorepo'
$pm2 = 'C:\Users\administrator2\AppData\Roaming\npm\pm2.cmd'
$env:PM2_HOME = 'C:\Users\administrator2\.pm2'

$port = 3105
foreach ($listener in (Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue)) {
  Write-Host "Encerrando PID $($listener.OwningProcess) da porta $port"
  Stop-Process -Id $listener.OwningProcess -Force
}

& $pm2 delete all
& $pm2 start "$projectRoot\ecosystem.config.cjs"
& $pm2 save
Start-Sleep -Seconds 5

$api = Invoke-WebRequest 'http://127.0.0.1:3105/ready' -UseBasicParsing -TimeoutSec 15
Write-Host "API: HTTP $($api.StatusCode) $($api.Content)"
& $pm2 status
