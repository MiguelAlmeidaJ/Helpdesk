# Allterus API

Backend REST independente para o aplicativo Allterus V2. A implementação foi
auditada contra o código PHP em `C:\xampp\htdocs\n3ti` e o schema real `nivel3`;
ela não depende do PHP em runtime e não altera o sistema web.

O relatório de evidências, paridade e limitações está em
[`docs/REAL-VALIDATION-REPORT.md`](docs/REAL-VALIDATION-REPORT.md). O contrato
estático está em [`docs/openapi.json`](docs/openapi.json). A preparação e o
rollout do banco de autorização isolado estão em
[`docs/AUTH-V2.md`](docs/AUTH-V2.md).

## Requisitos e configuração

- Node.js 20 ou superior.
- MariaDB com uma conta própria de privilégio mínimo.
- Um banco de teste separado para migrations e testes de mutação.
- Diretório de uploads gravável pela API.

```powershell
Copy-Item .env.example .env
npm install
npm run typecheck
npm run lint
npm test
npm run build
```

Não use `root` na configuração definitiva. A conexão PHP real usa MariaDB,
charset `utf8` e timezone `-03:00`; a API preserva esse timezone.

## Arquitetura e segurança

O fluxo é rota → validação Zod → autenticação → permissão/escopo → serviço →
repository. SQL fica nos repositories, valores são parametrizados e ordenação usa
whitelist. Usuário externo sem vínculo em `clientes_usuarios` recebe escopo vazio.

Login aceita `user_login` ou `user_mail`, exige `user_sts=1` e verifica bcrypt
compatível com `password_verify`, inclusive `$2y$`. Com
`AUTHZ_V2_ENABLED=true`, identidade materializada, sessões e RBAC ficam no banco
Auth V2, sem fallback para permissões legadas.

Mutações exigem `Idempotency-Key`, transação, lock, versão derivada e máquina de
estados. A migration das tabelas `api_*` nunca é executada automaticamente no
startup; cada ambiente deve aplicá-la de forma explícita e controlada.

No servidor local integrado, o estado da conexão real e a auditoria final de
paridade estão documentados em
[`docs/PRODUCTION-CONNECTION.md`](docs/PRODUCTION-CONNECTION.md). A variável
`BUSINESS_WRITES_ENABLED` permite bloquear todas as mutações de negócio sem
impedir login e consultas.

## SLA, anexos e jobs

O SLA usa abertura + minutos configurados por nível + somente esperas encerradas.
Esperas abertas não pausam o relógio. A subcategoria 97 muda a interação usada
pelo sino, não o vencimento. O timezone é `America/Sao_Paulo`/`-03:00`.

Anexos legados são lidos de `documentos` (disco) e `imagens` (BLOB). Novos
arquivos têm nome físico UUID, validação de conteúdo, MIME/extensão em allowlist e
download autenticado.

O worker pode processar recorrência, ativação de Agendados e outbox por flags
independentes. Não habilite a mesma rotina em dois schedulers.
`SCHEDULED_ACTIVATION_ENABLED` promove de forma idempotente os chamados cuja
abertura chegou.

## Migrations

A aplicação nunca executa migration no startup. `migration:apply` recusa produção
e exige `MIGRATIONS_ALLOW_APPLY=true`. Use somente banco de teste descartável:

```powershell
$env:NODE_ENV='test'
$env:MIGRATIONS_ALLOW_APPLY='true'
npm run migration:apply
```

Swagger fica em `/docs` quando `SWAGGER_ENABLED=true`. O healthcheck é `/health`,
o readiness é `/ready` e as rotas de negócio começam em `/api/v1`.
