$ErrorActionPreference = 'Stop'
$Host.UI.RawUI.WindowTitle = 'EAS - ENVIAR CHAVE PARA HELPDESK'

Set-Location 'C:\Users\administrator2\Desktop\projeto-allterus-monorepo\apps\mobile'

Write-Host ''
Write-Host 'ENVIAR A CHAVE CORRETA PARA O PACOTE HELPDESK' -ForegroundColor Cyan
Write-Host 'Pacote: br.com.nivel3ti.helpdesk' -ForegroundColor Green
Write-Host ''
Write-Host 'Escolha:' -ForegroundColor Yellow
Write-Host '1. Perfil production'
Write-Host '2. credentials.json: Upload/Download credentials between EAS servers and your local json'
Write-Host '3. Update credentials on Expo servers with values from credentials.json'
Write-Host ''

corepack pnpm dlx eas-cli@latest credentials --platform android

Write-Host ''
Write-Host 'O comando terminou. Nao feche esta janela se houver alguma mensagem de erro.' -ForegroundColor Yellow
