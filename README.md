# Allterus monorepo

Workspace pnpm contendo a API Fastify e o aplicativo Expo.

## Estrutura

- `apps/api`: API e worker
- `apps/mobile`: aplicativo Expo
- `packages/database`: schema Prisma somente de leitura do banco legado

A autorização V2 usa um banco MySQL separado, mantendo os dados operacionais no
legado. Veja [apps/api/docs/AUTH-V2.md](apps/api/docs/AUTH-V2.md) para preparar,
ativar e reverter o rollout.

## Desenvolvimento

```powershell
corepack pnpm install
corepack pnpm dev:api
corepack pnpm dev:mobile
```

## Validação

```powershell
corepack pnpm lint
corepack pnpm typecheck
corepack pnpm test
corepack pnpm build
```

Execute os comandos a partir da raiz do monorepo.
