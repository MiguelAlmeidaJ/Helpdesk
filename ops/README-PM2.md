# Operação da API Allterus com PM2

O diretório operacional pertence ao usuário `administrator2`:

```text
C:\Users\administrator2\Desktop\projeto-allterus-monorepo
```

O PM2 mantém somente a API. Os aplicativos Android e iOS consomem essa API por
HTTPS e são distribuídos pelas respectivas lojas.

## Ativar a porta oficial

Abra o PowerShell como Administrador e execute uma vez:

```powershell
Set-ExecutionPolicy -Scope Process Bypass
& 'C:\Users\administrator2\Desktop\projeto-allterus-monorepo\ops\switch-to-official-ports.ps1'
```

O script libera a porta 3105, inicia a API pelo PM2, salva a lista e valida
o endpoint `/ready`.

## Comandos diários

```powershell
pm2 status
pm2 logs allterus-api
pm2 restart allterus-api
pm2 save
```

## Atualização

```powershell
cd C:\Users\administrator2\Desktop\projeto-allterus-monorepo
corepack pnpm install --frozen-lockfile
corepack pnpm --filter @allterus/api build
pm2 restart allterus-api
```

Não execute migrations nesse fluxo. Elas exigem autorização e banco de teste,
conforme o README da API.

## Logs

```text
logs\api.out.log
logs\api.error.log
```
