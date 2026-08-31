# @allterus/database

Pacote Prisma compartilhado do monorepo.

Por padrão, os comandos reutilizam as variáveis `DATABASE_*` de
`apps/api/.env.local`. Para usar outra conexão, copie `.env.example` para
`.env` neste pacote e informe uma `DATABASE_URL`.

```sh
corepack pnpm --filter @allterus/database db:pull
corepack pnpm --filter @allterus/database generate
```
