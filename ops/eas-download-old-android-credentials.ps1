$ErrorActionPreference = 'Stop'
$Host.UI.RawUI.WindowTitle = 'EAS - CHAVE ANTIGA ALLTERUS'
$env:EAS_ANDROID_APPLICATION_ID = 'br.com.nivel3.allterus'

Set-Location 'C:\Users\administrator2\Desktop\projeto-allterus-monorepo\apps\mobile'

Write-Host ''
Write-Host 'GERENCIADOR DA CHAVE ANTIGA DO ANDROID' -ForegroundColor Cyan
Write-Host 'Pacote temporario: br.com.nivel3.allterus' -ForegroundColor Green
Write-Host ''
Write-Host 'Escolha:' -ForegroundColor Yellow
Write-Host '1. Perfil production'
Write-Host '2. credentials.json: Upload/Download credentials between EAS servers and your local json'
Write-Host '3. Download credentials from EAS to credentials.json'
Write-Host ''

corepack pnpm dlx eas-cli@latest credentials --platform android

Write-Host ''
Write-Host 'O comando terminou. Nao feche esta janela se houver alguma mensagem de erro.' -ForegroundColor Yellow
