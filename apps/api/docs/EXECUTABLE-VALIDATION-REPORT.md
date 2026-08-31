# Relatório de validação executável

Data: 30/07/2026  
Escopo: `allterus-api`, banco isolado `nivel3_api_test` e consultas finais de
confirmação somente leitura em `information_schema`.

## Resultado executivo

A API foi compilada, testada e executada com Node.js 24.18.1 e npm 11.16.0.
Lint, typecheck, build, OpenAPI, testes unitários, testes de integração, suíte
completa e auditoria de dependências encerraram com código zero.

O banco mutável usado foi exclusivamente `nivel3_api_test`. A consulta final de
metadados confirmou zero tabelas `api_*` em `nivel3`. Nenhum arquivo PHP em
`C:\xampp\htdocs\n3ti` foi alterado e nenhum serviço de produção foi reiniciado.

A API está pronta para integração do aplicativo em ambiente de
desenvolvimento/homologação. Publicação em produção ainda exige planejamento de
rollout, credencial de banco de privilégio mínimo, aplicação manual das migrations
no ambiente de destino e configuração/ensaio do SMTP real.

## Ambiente e dependências

- Node.js: `v24.18.1`.
- npm: `11.16.0`.
- Instalação inicial: 304 pacotes adicionados, 305 auditados.
- Grafo final, após atualizações de segurança: 283 pacotes auditados.
- Warning não bloqueante: o npm informou que o script de instalação de
  `esbuild@0.28.1` não estava previamente aprovado por `allow-scripts`. Mesmo
  assim, `tsx`, Vitest e build funcionaram normalmente.
- Nenhum uso de `--force` ou `--legacy-peer-deps`.

A primeira auditoria encontrou 11 ocorrências: 2 moderadas, 7 altas e 2 críticas.
As críticas estavam na cadeia `@fastify/jwt`/`fast-jwt`. Foram atualizados, sem
forçar resolução:

- `@fastify/jwt` para 10.2.1;
- `@fastify/swagger-ui` para 6.1.1;
- `file-type` para 22.0.1;
- `nodemailer` para 9.0.3;
- `eslint` para 10.0.0 e `@eslint/js` para 10.0.1.

Depois das atualizações, `npm audit` encontrou **0 vulnerabilidades** e toda a
suíte foi repetida.

## Resultado dos comandos

| Verificação          | Executada | Resultado | Evidência                             |
| -------------------- | --------: | --------- | ------------------------------------- |
| `npm install`        |       sim | aprovado  | dependências instaladas sem `--force` |
| lint                 |       sim | aprovado  | `npm run lint`, código 0              |
| typecheck            |       sim | aprovado  | `npm run typecheck`, código 0         |
| testes unitários     |       sim | 24/24     | 5 arquivos, código 0                  |
| testes de integração |       sim | 16/16     | 1 arquivo, código 0                   |
| testes completos     |       sim | 40/40     | `npm test`, código 0                  |
| build                |       sim | aprovado  | `npm run build`, código 0             |
| `npm audit`          |       sim | aprovado  | 0 vulnerabilidades                    |
| execução dev         |       sim | aprovado  | `npm run dev`, porta temporária 3101  |
| execução produção    |       sim | aprovado  | `npm start`, porta temporária 3102    |
| OpenAPI              |       sim | aprovado  | 34 operações registradas/documentadas |

Não há testes `.skip` ou `.todo`. Testes ignorados: **0**.

## Banco de teste, fixtures e migrations

Foi criado o banco separado `nivel3_api_test`. Somente a estrutura das 23 tabelas
legadas necessárias foi copiada; nenhuma linha real, trigger ou job foi copiado.
As fixtures usam somente identidades, e-mails, credenciais, clientes, atendimentos
e arquivos sintéticos.

As fixtures cobrem usuários interno, externo, administrador, sem permissão e sem
clientes; clientes dentro e fora do escopo; status 0 a 5 e desconhecido; SLA
normal, alerta, vencido e finalizado; esperas; tipos de histórico 1 a 12; documento
em disco; imagem BLOB; e dados mensais/trimestrais das quatro áreas.

A migration `001_api_infrastructure.sql` foi aplicada somente em
`nivel3_api_test` e reaplicada com sucesso controlado por `CREATE TABLE IF NOT
EXISTS`. Resultado final:

| Tabela                 | Engine | Collation            |
| ---------------------- | ------ | -------------------- |
| `api_sessions`         | InnoDB | `utf8mb4_unicode_ci` |
| `api_idempotency_keys` | InnoDB | `utf8mb4_unicode_ci` |
| `api_outbox_events`    | InnoDB | `utf8mb4_unicode_ci` |

Foram confirmadas 14 entradas de índice e 2 foreign keys. Não existe migration de
rollback no projeto; por isso rollback estrutural não foi executado.

Proteções obrigatórias:

- `NODE_ENV=test`;
- `MIGRATIONS_ALLOW_APPLY=true`;
- `TEST_DATABASE_NAME` obrigatório e diferente de `nivel3`;
- `DATABASE_NAME` idêntico a `TEST_DATABASE_NAME`;
- testes de integração abortam para produção ou banco divergente.

Uma tentativa deliberada de executar a migration com `DATABASE_NAME=nivel3` foi
bloqueada antes da conexão. A consulta final retornou
`real_api_tables = 0`.

## Cobertura funcional

Os 24 testes unitários cobrem status, máquina de estados, permissões, escopo,
dashboard, SLA e subcategoria 97, sanitização, paginação, ordenação,
idempotência, tokens/sessões, segurança de anexos, OpenAPI, schemas Zod, datas e
mapeamento do histórico.

Os 16 cenários de integração agrupam as seguintes verificações:

- login por usuário/e-mail, credencial inválida, usuário inativo e `/auth/me`;
- refresh, rotação, reutilização, revogação da família, logout e logout-all;
- permissões e escopo interno/externo, inclusive acesso direto, histórico e anexo;
- oito rankings mensais/trimestrais, período sem dados e permissão;
- listagem, filtros, paginação, ordenação, resumo, detalhe e status desconhecido;
- abertura, agendamento, edição e validação de relações;
- assumir com dois técnicos concorrentes, version conflict e transições;
- direcionar, recusar, espera única, retomar, concluir e finalizar;
- idempotência e rollback transacional da outbox;
- histórico paginado, tipos 1 a 12, ordenação e sanitização;
- documento em disco, imagem BLOB, autenticação, escopo, upload e exclusão;
- limite, extensão proibida, MIME real divergente e path traversal;
- compensação do arquivo quando a transação de upload falha;
- outbox com claim atômico entre workers concorrentes, processamento único,
  falha persistida, retry e idempotência.

Defeitos reais encontrados e corrigidos durante os testes:

1. O error handler era registrado depois dos plugins encapsulados e não tratava
   corretamente alguns erros de rota.
2. A detecção de reutilização do refresh revogava a família dentro de uma
   transação que era revertida pelo próprio erro.
3. O worker selecionava o evento antes de um claim condicional completo, permitindo
   processamento duplicado entre instâncias concorrentes.
4. O Swagger dinâmico tinha as 34 rotas, mas nenhum component schema. A API agora
   serve o contrato estático completo e o exportador compara esse contrato com as
   rotas efetivamente registradas.
5. Foram corrigidas incompatibilidades estritas de TypeScript/ESM e handlers de
   rotas assíncronos sem necessidade.
6. O limite do multipart era detectado, mas convertido em erro 500 pelo handler
   global. O erro agora é exposto como `FILE_TOO_LARGE` com HTTP 413.

## Execução manual

Com fixtures e banco de teste, `npm run dev` respondeu:

- `GET /health`: 200, `ok`;
- `GET /ready`: 200, `ready`;
- `GET /docs`: 200;
- `GET /docs/json`: JSON válido com 34 operações;
- `POST /api/v1/auth/login`: token Bearer de fixture;
- `GET /api/v1/auth/me`: usuário sintético `internal`;
- `GET /api/v1/dashboard`: 200;
- `GET /api/v1/atendimentos`: listagem paginada;
- `GET /api/v1/atendimentos/1003`: detalhe esperado.

Após `npm run build`, `npm start` foi executado com `NODE_ENV=production`, ainda
apontando exclusivamente para `nivel3_api_test`. Health, ready e login responderam
corretamente. Com `SWAGGER_ENABLED=false`, `/docs` retornou 404.

O servidor possui handlers de `SIGINT`/`SIGTERM`, chama `app.close()` e o hook
`onClose` encerra o pool MariaDB. O worker continua em processo e script separados
e é desabilitado por padrão.

## OpenAPI

`npm run openapi` normalizou `docs/openapi.json` e comparou as operações do
documento com as rotas Fastify. Foram confirmadas 34 operações em ambos os lados.
O teste automático valida JSON, referências locais, quantidade de operações,
IDs de anexos com origem, bearer auth, erros, multipart, enums, `allowedActions`,
versão e `Idempotency-Key`.

Em runtime, `/docs/json` serve o mesmo contrato completo usado pelo teste, em vez
do documento dinâmico incompleto.

## Segurança

Confirmado:

- `.env`, `.env.*.local`, logs, build, coverage e temporários ignorados;
- secrets obrigatórios com no mínimo 32 caracteres e access/refresh distintos;
- inicialização falha sem configuração obrigatória;
- autenticação e senha/refresh token redigidos dos logs;
- respostas 500 não expõem stack trace;
- Helmet, CORS explícito e rate limit global;
- limite adicional no upload, detecção por conteúdo, extensão, MIME e traversal;
- queries parametrizadas; fragmentos dinâmicos vêm de allowlists;
- refresh token persistido somente como SHA-256;
- migrations nunca são executadas na inicialização;
- worker separado e desabilitado por padrão;
- `npm audit`: 0 vulnerabilidades.

A conta `root` sem senha existe somente no `.env.test.local` ignorado e foi usada
exclusivamente no servidor local conforme autorização. Não foi escrita no código
nem incluída em logs/relatórios.

## Integridade de produção

- Escritas executadas no banco real `nivel3`: **nenhuma**.
- Migrations executadas no banco real: **nenhuma**.
- Tabelas `api_*` no banco real ao final: **0**.
- Arquivos alterados em `C:\xampp\htdocs\n3ti`: **nenhum**.
- Serviços de produção reiniciados: **nenhum**.
- Aplicativo React Native implementado nesta etapa: **não**.

## Prontidão e pendências

O backend está pronto para o aplicativo consumir em desenvolvimento/homologação.
Antes de produção:

1. criar usuário MariaDB de privilégio mínimo;
2. planejar e aplicar manualmente as migrations no banco de destino;
3. configurar secrets e origens CORS definitivos;
4. validar entrega SMTP real e política operacional do worker;
5. definir convivência com jobs, WhatsApp e feedback ainda mantidos pelo PHP;
6. executar smoke test pós-deploy sem reiniciar serviços do PHP.

Checklist técnico:

- [x] Node.js e npm encontrados
- [x] Dependências instaladas
- [x] Lint, typecheck e build aprovados
- [x] Banco de teste separado e protegido
- [x] Migrations aplicadas somente no teste
- [x] Fixtures sintéticas
- [x] Testes unitários, integração e suíte completa aprovados
- [x] Autenticação, refresh, permissões e escopo validados
- [x] Dashboard, atendimentos, concorrência e histórico validados
- [x] Anexos e outbox validados
- [x] OpenAPI validada
- [x] API executada em desenvolvimento
- [x] Build e API de produção executados contra o banco de teste
- [x] Nenhuma escrita no banco real
- [x] Relatório executável criado
