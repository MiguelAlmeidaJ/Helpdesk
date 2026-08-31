# Auth e autorização V2

A Fase 1 mantém atendimentos, clientes, empresas, RD e demais dados operacionais no banco legado. O banco novo guarda somente identidade materializada, sessões e autorização. A API é a única autoridade de `allowedActions`; o mobile apenas renderiza as ações retornadas.

## Estrutura

A migration `migrations/auth/001_auth_v2.sql` cria:

- `auth_users`: vínculo único por `legacy_user_id` e cópia mínima da identidade; login não é único porque o legado possui colisões reais;
- `roles`, `permissions`, `role_permissions` e `user_roles`;
- `user_permissions`: override individual `ALLOW` ou `DENY`;
- `authorization_audit`: antes/depois das alterações administrativas;
- `api_sessions`: refresh tokens V2 rotacionáveis e revogáveis.

A permissão efetiva é `(permissões das roles ativas + ALLOW individual) - DENY individual`. Um `DENY` individual sempre prevalece. Nenhum código de função ou permissão antiga é convertido automaticamente em capability V2.

## Preparação local

Na raiz do monorepo:

```powershell
Copy-Item apps/api/.env.example apps/api/.env
corepack pnpm install
```

Preencha os dois conjuntos de credenciais. `DATABASE_*` aponta para o banco legado e `AUTH_DATABASE_NAME` deve ser `helpdeskv2`, o banco novo da refatoração gradual. A conta usada na primeira migration precisa conseguir criar o database e as tabelas. Se `AUTH_DATABASE_PASSWORD` estiver vazia, a API reutiliza `DATABASE_PASSWORD`; depois da preparação, uma conta dedicada pode ser adotada sem alterar o schema.

Com `AUTHZ_V2_ENABLED=false`, prepare a estrutura sem trocar a autorização ativa:

```powershell
Set-Location apps/api
$env:AUTH_MIGRATIONS_ALLOW_APPLY='true'
corepack pnpm migration:auth
$env:AUTH_MIGRATIONS_ALLOW_APPLY='false'
corepack pnpm auth:sync-users
```

`auth:sync-users` percorre usuários legados em lotes e faz upsert pelo `legacy_user_id`. O login também materializa um usuário válido sob demanda. Login, nome, e-mail, estado e metadados mínimos são sincronizados; roles e overrides nunca vêm do legado.

## Primeiro administrador

Escolha o `user_id` de um usuário legado ativo e configure temporariamente no `.env`:

```text
AUTH_BOOTSTRAP_LEGACY_USER_ID=123
```

Execute `corepack pnpm auth:seed` dentro de `apps/api`. O seed sincroniza o catálogo, cria ou atualiza os cinco papéis iniciais e atribui `Administrador de Acesso` ao usuário escolhido. Remova `AUTH_BOOTSTRAP_LEGACY_USER_ID` do `.env` depois. A API impede alterações que deixariam o sistema sem alguém capaz de administrar usuários ou papéis.

## Senhas

O hash bcrypt produzido pelo PHP (`$2y$`) é verificado de forma compatível pela API. A migration não conhece senha em texto puro. O hash é copiado na materialização; se a cópia estiver desatualizada, um login válido contra o legado atualiza o hash V2. Nesta fase o PHP continua sendo a origem da credencial.

## Ativação e rollback

Depois de atribuir os papéis necessários, altere `AUTHZ_V2_ENABLED=true` e reinicie API e worker. Com a flag ligada, autenticação, sessões e permissões vêm do banco V2 e não existe fallback para permissões antigas. O identificador legado continua no contexto para preservar autoria e relacionamentos operacionais.

Para rollback durante a preparação, volte `AUTHZ_V2_ENABLED=false` e reinicie. A API retorna ao mecanismo legado sem apagar o banco novo. Não use os dois mecanismos simultaneamente para decidir a mesma requisição.

`SCHEDULED_ACTIVATION_ENABLED=true` habilita no worker a promoção idempotente de `Agendado` para `Aguardando execução` quando chega `atd_abertura`. Habilite uma única instância responsável por esse job. `RECURRENCE_ENABLED` e `OUTBOX_ENABLED` são flags independentes.

## Papéis iniciais

- `Usuário do App`: visualizar e criar atendimentos;
- `Técnico`: iniciar, retomar, concluir, direcionar, recusar, interagir e operar anexos próprios;
- `Qualidade`: colocar em espera, finalizar, editar e operar conteúdo inclusive de terceiros;
- `Gerência`: visualizar, interagir e editar por padrão;
- `Administrador de Acesso`: gerenciar usuários, papéis, overrides e auditoria.

O painel mobile fica em Perfil → Administração de acesso e aparece somente com `acesso.visualizar`.

## Exceção de plantão

Entre 19:00 (inclusive) e 07:00 (exclusive), no fuso `America/Sao_Paulo`, qualquer usuário que já tenha acesso ao atendimento pode colocar um chamado **Em execução** em espera. Fora dessa janela, a ação volta a exigir `atendimentos.colocar_espera`. A restrição de status permanece: chamados Aguardando, Em espera, Concluídos ou Finalizados não recebem essa ação.

## Implantação com PM2

```powershell
Set-Location C:\Users\administrator2\Desktop\projeto-allterus-monorepo
corepack pnpm build
pm2 restart ecosystem.config.cjs --update-env
pm2 save
pm2 logs allterus-api
```

Se o worker ainda não existir, use `pm2 start ecosystem.config.cjs --only allterus-worker --update-env`. O healthcheck é `/health`; `/ready` testa os dois bancos quando a V2 está ativa.
