# Relatório de validação real

Data da auditoria: 30/07/2026.  
Escopo: PHP e MariaDB somente leitura; alterações limitadas a `allterus-api/`.

> Atualização executável em 30/07/2026: Node.js 24.18.1 foi instalado, o banco
> isolado `nivel3_api_test` foi criado e lint, typecheck, build, 40 testes,
> OpenAPI, execução dev/produção e `npm audit` foram aprovados. O resultado atual
> está em `docs/EXECUTABLE-VALIDATION-REPORT.md`. As observações abaixo preservam
> a evidência histórica da auditoria estática anterior.

## 1. Resultado executivo

O backend provisório foi confrontado com o sistema real e corrigido nos módulos de
autenticação, permissões, escopo, rankings, atendimentos, SLA, histórico, anexos e
lookups. Nomes provisórios de tabelas/colunas e a regra fictícia de 24 horas para a
subcategoria 97 foram removidos.

As consultas de leitura estão alinhadas ao schema real. Os oito rankings foram
comparados em um período com dados, com identificadores pessoais substituídos por
hash durante a validação, e produziram a mesma sequência e os mesmos totais.

A etapa posterior tornou a API compilável, testada e executável contra o banco
isolado `nivel3_api_test`. As tabelas `api_*` continuam ausentes do banco real,
como planejado. A API está pronta para integração do app em
desenvolvimento/homologação; produção ainda exige rollout e migrations manuais.

## 2. Caminhos encontrados

| Item           | Caminho confirmado                                                        |
| -------------- | ------------------------------------------------------------------------- |
| Allterus PHP   | `C:\xampp\htdocs\n3ti`                                                    |
| Backend        | `C:\Users\Administrator\Desktop\projeto-allterus-mobile-apk\allterus-api` |
| Análise mobile | `C:\xampp\htdocs\n3ti\ANALISE-MOBILE-ALLTERUS.md`                         |
| Design system  | `C:\xampp\htdocs\n3ti\DESIGN-SYSTEM-MOBILE-ALLTERUS.md`                   |

O projeto PHP foi reconhecido por `index.php`, `all/`, `atd/`, `home/`, `css/` e
`img/`.

## 3. Banco identificado

`all/conect.php:4-16` é a fonte da conexão principal. O código confirma:

- PDO MySQL;
- host local;
- banco `nivel3`;
- charset `utf8`;
- timezone de sessão `-03:00`.

A conexão de inspeção confirmou MariaDB `10.4.32-MariaDB`. `CURRENT_USER`,
`USER`, `DATABASE`, hostname, databases e grants foram consultados antes do
schema. Credenciais, hostname e dados pessoais não são reproduzidos aqui.

O acesso administrativo fornecido foi usado somente na auditoria. `.env.example`
continua exigindo outra conta e não contém `root`.

## 4. Auditoria do backend encontrado

Esta tabela registra o estado encontrado antes da correção e o desfecho.

| Módulo             | Implementação encontrada        | Evidência real                        | Situação inicial     | Correção                                          |
| ------------------ | ------------------------------- | ------------------------------------- | -------------------- | ------------------------------------------------- |
| Autenticação       | colunas genéricas               | `index.php:57-141`, `usuarios.user_*` | incompatível         | login/e-mail, ativo e bcrypt reais                |
| Sessões            | tabelas `api_*`                 | sessão PHP não serve ao mobile        | parcialmente correta | FK para `usuarios.user_id`; ainda exige migration |
| Permissões         | flags booleanas presumidas      | `all/permissoes.php:211-326`          | incompatível         | caracteres numéricos e limiares reais             |
| Escopo por cliente | vínculo conceitual              | `clientes_usuarios`, listagem/detalhe | parcialmente correta | filtro SQL prévio; vínculo vazio = `1=0`          |
| Dashboard          | indicadores/rankings presumidos | oito arquivos de ranking PHP          | incompatível         | oito queries reais                                |
| Listagem           | schema genérico                 | `atd/lib/home_data.php`               | incompatível         | joins, filtros, 50 itens e SLA reais              |
| Detalhe            | campos genéricos                | `atd/atd_detalhe.php`                 | incompatível         | campos e relacionamentos reais                    |
| Abertura           | colunas presumidas              | `atd/atd.php`, `atd_detalhe.php`      | baseada em hipótese  | insert real e vínculos validados                  |
| Edição             | `updated_at` inexistente        | `atd_detalhe.php:646-736`             | incompatível         | campos reais, lock e versão derivada              |
| Transições         | matriz segura provisória        | ações em `atd_detalhe.php:827-1370`   | parcialmente correta | origens reais e proteção adicional                |
| SLA                | horas e regra 97 fictícia       | `home_data.php:351-615`               | incompatível         | minutos, esperas encerradas e sino real           |
| Histórico          | colunas genéricas               | `interatividade.inter_*`              | incompatível         | schema e tipos reais, saída sanitizada            |
| Anexos             | modelo único presumido          | PHP de anexos + duas tabelas          | parcialmente correta | disco + BLOB, download legado                     |
| Lookups            | nomes genéricos                 | AJAX e query da listagem              | incompatível         | colunas, pais e ativos reais                      |
| Notificações       | outbox/worker genérico          | SMTP, WhatsApp e jobs PHP             | baseada em hipótese  | worker desabilitado; sem simular paridade         |

## 5. Schema confirmado

Foram usados `information_schema`, `SHOW TABLES`, `DESCRIBE`, `SHOW CREATE`,
`SHOW INDEX` e metadados de constraints/engine/collation.

Tabelas diretamente mapeadas:

- `usuarios`, `clientes`, `clientes_usuarios`, `pessoas`, `locais`;
- `roles`, `permissions`, `role_permissions`, `user_roles`, `user_permissions`;
- `categorias`, `subcategorias`, `itens`, `configuracao`;
- `atendimentos`, `interatividade`, `espera`, `concluido`;
- `documentos`, `imagens`;
- `tarefas`, `tarefas_terc_andar`, `inter_tarefa`.

Views confirmadas:

- `vw_fluxo_caixa_realizado`;
- `vw_ia_atendimentos`.

`vw_ia_atendimentos` não foi usada como atalho porque seu mapeamento diverge do
fluxo atual. No núcleo de atendimento, várias relações são implícitas; a ausência
de FK não foi interpretada como ausência da relação funcional.

## 6. Autenticação

`index.php:66-129` consulta usuário ativo por `user_login` ou, na UI V2,
`LOWER(user_mail)`, chama `password_verify`, grava a sessão PHP e carrega clientes
e nove módulos.

A consulta mascarada de algoritmo encontrou predominantemente bcrypt `$2y$` com
comprimento esperado, além de nulos e uma anomalia fora do formato aceito. A API
normaliza `$2y$` para verificação pelo `bcryptjs` e falha fechada para formatos não
confirmados. Nenhum hash foi exibido ou regravado.

## 7. Permissões e escopo

`all/permissoes.php:240-245` confirma:

| Posição | Regra                                   |
| ------: | --------------------------------------- |
| `m3_00` | visualizar quando `>=1`                 |
| `m3_01` | criar quando `>=2`; editar quando `>=3` |
| `m3_02` | executar quando `>=2`                   |
| `m3_03` | colocar em espera quando `>=2`          |
| `m3_04` | recusar quando `>=2`                    |
| `m3_05` | editar terceiros quando `>=2`           |

O papel RBAC `administrador` faz override global no módulo de Atendimento; a
visibilidade do Dashboard continua exigindo `tipo_usuario=1`. Os sete slugs RBAC de atendimento
existem, mas o módulo PHP continua efetivamente híbrido e usa os caracteres
legados, exceto pelo administrador. A API centraliza esse mapeamento em um único
resolvedor semântico.

`tipo_usuario=2` usa somente IDs de `clientes_usuarios`. Listagem, detalhe,
solicitantes, locais, histórico e anexos só são consultados depois do escopo.
Nenhum vínculo resulta em consulta vazia, nunca acesso global.

## 8. Dashboard e paridade

Fontes:

- `home/partials/dashboard/rankings/data/period.php`;
- `views/monthly/ti.php`, `devops.php`, `mkt.php`, `qa.php`;
- `data/ti-quarterly.php`, `devops-quarterly.php`, `mkt-quarterly.php`,
  `qa-quarterly.php`.

Regras preservadas:

- TI mensal usa atendimentos 4/5 por abertura e funções 1, 2, 4, 5 e 6;
- DevOps soma atendimentos por abertura e tarefas por fechamento, funções 9..14;
- MKT usa `tarefas_terc_andar`, status 4, por fechamento;
- QA une interações tipo 1 de atendimento/tarefa e preserva o agrupamento PHP;
- o trimestre é sempre o trimestre civil atual;
- TI trimestral inclui função 3;
- QA trimestral nomeia somente função 7 e mantém o agrupamento peculiar por usuário;
- períodos explícitos invertidos são trocados, como no PHP;
- datas correntes são resolvidas em `America/Sao_Paulo`.

Comparação somente leitura em julho e no 3º trimestre de 2026:

| Ranking           | Query web confirmada   | Query API                           | Resultado comparado |
| ----------------- | ---------------------- | ----------------------------------- | ------------------- |
| TI mensal         | `monthly/ti.php`       | `DashboardRepository.monthly('ti')` | igual, 11 linhas    |
| DevOps mensal     | `monthly/devops.php`   | `monthly('devops')`                 | igual, 8 linhas     |
| MKT mensal        | `monthly/mkt.php`      | `monthly('marketing')`              | igual, 5 linhas     |
| QA mensal         | `monthly/qa.php`       | `monthly('qa')`                     | igual, 5 linhas     |
| TI trimestral     | `ti-quarterly.php`     | `quarterly('ti')`                   | igual, top 3        |
| DevOps trimestral | `devops-quarterly.php` | `quarterly('devops')`               | igual, top 3        |
| MKT trimestral    | `mkt-quarterly.php`    | `quarterly('marketing')`            | igual, top 3        |
| QA trimestral     | `qa-quarterly.php`     | `quarterly('qa')`                   | igual, top 3        |

Os nomes foram transformados com SHA-256 durante a comparação e não foram
registrados. Os planos dos quatro formatos mensais e dos dois formatos trimestrais
distintos foram aceitos por `EXPLAIN`.

## 9. Atendimentos

`atd/lib/home_data.php` confirmou a listagem, filtros, ordenação, paginação de 50,
joins e técnicos elegíveis. A API usa somente colunas reais e não usa `SELECT *`.
Sem filtro explícito, a lista usa status 1/2/3/5, tipos 0..6 e ordenação por SLA
crescente, exatamente como os defaults do PHP.
Foi incluído `/atendimentos/resumo` com os cards reais:

- aguardando 1, execução 2, espera 3, concluído 5, finalizado 4, agendado 0;
- “abertos” soma 1, 2, 3 e 5;
- o cartão “Todos” legado soma 0..4 e, por compatibilidade, exclui 5.

Detalhe inclui cliente, solicitante, local, classificações, técnico, descrições,
datas, recorrência indicativa, anexos, SLA e `allowedActions`.

Abertura e edição validam relações pai/filho, ativos, escopo e elegibilidade do
técnico. A API não reproduz interpolação SQL, POST forjado, edição parcial nem
atribuição concorrente do PHP.

## 10. Status, concorrência e idempotência

Distribuição observada:

| Status | Quantidade |
| -----: | ---------: |
|      0 |          4 |
|      1 |          6 |
|      2 |          9 |
|      3 |         97 |
|      4 |     55.183 |
|   2287 |          1 |

Status 5 é válido no PHP, embora não houvesse linha atual no momento da inspeção.
O registro 2287 é anômalo, é retornado como `unknown` e não pode sofrer mutação.

Matriz segura implementada:

| Origem | Destino | Ação                                    |
| ------ | ------- | --------------------------------------- |
| 0      | 1       | somente job legado, sem endpoint manual |
| 1      | 2       | assumir                                 |
| 1/2    | 1       | direcionar ou recusar                   |
| 1/2    | 3       | colocar em espera                       |
| 3      | 2       | retomar                                 |
| 2      | 5       | concluir                                |
| 2/3/5  | 4       | finalizar                               |

As mutações usam transação, `FOR UPDATE`, compare-and-set de status,
`Idempotency-Key`, histórico e outbox. Como `atendimentos` não possui
`updated_at`/versão, a versão é CRC32 dos campos mutáveis reais.

## 11. SLA

Fonte principal: `atd/lib/home_data.php:351-362` e `568-615`.

Regra implementada:

```text
vencimento = abertura + SLA do nível em minutos + esperas encerradas
```

- níveis 1..5 usam `sla_n1..sla_n5`;
- nível 6 usa `sla_n12`, como a listagem;
- espera aberta não é somada e não pausa o relógio;
- status 4 é apresentado como concluído para SLA;
- subcategoria 97 altera somente a origem temporal do sino;
- demais subcategorias usam a última interação tipo 1 ou 6;
- faixas do sino usam `sla_n1`, `sla_n2`, `sla_n3`;
- não foi copiado o prazo fixo divergente de 20 horas do detalhe.

A função pura e os testes foram atualizados. Eles não puderam ser executados sem
Node.js. A fórmula SQL do PHP e a reconstrução usada pela API foram comparadas
para 20 atendimentos anonimizados, sem divergências de vencimento.

## 12. Histórico e anexos

`interatividade` usa `inter_id`, `inter_atd`, `inter_user`, `inter_tipo`,
`inter_data` e `inter_desc`. A API pagina em ordem decrescente, resolve o autor,
mapeia os tipos 1..12 e sanitiza HTML.

Anexos foram confirmados em:

- `atd/add_arquivos.php:1-122`: grava em `uploads/` e registra `documentos`;
- `atd/busca_img_docs.php:1-79`: une documentos e imagens;
- `atd/delete_document.php` e `delete_image.php`: exclusão e histórico;
- `documentos`: caminho, nome original, MIME e data;
- `imagens.img_atd`: `LONGBLOB`.

A API consegue listar/baixar os dois formatos. Upload novo mantém o caminho legado
`../uploads/<uuid>` no banco, mas valida conteúdo, MIME, extensão, tamanho e
traversal. Nenhum upload ou delete real foi executado.

## 13. Lookups

Confirmados:

- clientes ativos, sempre escopados;
- solicitantes e locais ativos vinculados ao cliente;
- categorias ativas de setor 1;
- subcategorias e itens ativos com relação pai/filho;
- técnicos ativos, ID maior que 1, funções 2, 3, 4, 5, 6, 7 e 9..14;
- tipos 0..7, níveis 0..6, prioridades 0..4 e formas 1..4.

## 14. Jobs, recorrência, feedback e notificações

`atd/lib/home_jobs.php` contém ativação de agendados, retorno de espera e geração
de recorrências. Esses jobs podem rodar durante a listagem web e não foram
executados. A API não possui scheduler concorrente.

E-mails e WhatsApp têm destinatários e efeitos diferentes por fluxo. A outbox é
gravada pelas mutações da API, mas o worker permanece desabilitado por padrão e
não afirma paridade de entrega.

Feedback por WhatsApp não ganhou endpoint: a regra externa ainda depende do PHP e
seria incorreto simulá-la. Está explicitamente indisponível na API nesta etapa.

## 15. Código corrigido

Principais correções:

- repositories com `user_*`, `clt_*`, `pessoa_*`, `local_*`, `cat_*`, `scat_*`,
  `itens_*`, `inter_*` e demais colunas reais;
- migration com FK para `usuarios(user_id)`;
- resolvedor de permissão numérico;
- oito rankings reais;
- escopo aplicado antes das queries;
- listagem/detalhe/cards/SLA reais;
- relações e técnicos validados em create/patch/direcionamento;
- status anômalo fail-closed;
- histórico e anexos legados;
- SQL removido dos handlers e concentrado nos repositories;
- timezone consistente em `-03:00`;
- OpenAPI substituída pelo contrato das rotas existentes.

## 16. Testes e comandos executados

Executado:

- localização por `rg`/PowerShell;
- leitura integral dos dois relatórios;
- inspeção direcionada de PHP, sem abrir páginas;
- comandos MariaDB de identidade, databases e grants;
- `SHOW`, `DESCRIBE`, `SHOW CREATE`, índices, constraints e `information_schema`;
- agregações mascaradas de domínios e distribuição;
- `EXPLAIN SELECT` dos formatos de ranking;
- `EXPLAIN SELECT` da listagem padrão completa;
- comparação somente leitura dos oito rankings;
- comparação de vencimento SLA em 20 registros, com zero divergência;
- parse JSON de `docs/openapi.json`;
- varredura estática para SQL em handlers e identificadores provisórios.

Não executado:

- `npm install`, lint, typecheck, testes, build e audit: Node/npm/npx realmente
  ausentes após `where`, `Get-Command` e verificação dos diretórios usuais;
- integração de escrita: proibida no banco real;
- testes de sessão: tabelas `api_*` ainda não foram criadas;
- migration, PHP mutável, jobs, upload ou notificações.

Foram deixados testes unitários de domínio, schemas e OpenAPI, além de um roteiro
de fixtures em `tests/fixtures/README.md`. O runner de integração recusa
explicitamente uma URL cujo banco seja `nivel3`.

Migrations executadas: **nenhuma**.  
Queries de escrita executadas no MariaDB: **nenhuma**.

## 17. Endpoints e prontidão

“Leitura validada” significa schema/query comparados no MariaDB; não significa
servidor Fastify executado.

| Endpoint                                 | Schema real confirmado | Regra real confirmada | Testado                          | Pronto para o app          |
| ---------------------------------------- | ---------------------- | --------------------- | -------------------------------- | -------------------------- |
| `GET /health`, `/ready`                  | sim                    | sim                   | estático; `SELECT 1` equivalente | após build                 |
| `POST /api/v1/auth/login`                | sim                    | sim                   | não, sessão gravaria             | após banco de teste        |
| `POST /api/v1/auth/refresh`              | tabelas API corrigidas | regra própria da API  | não                              | após migration/teste       |
| `POST /api/v1/auth/logout`, `logout-all` | tabelas API corrigidas | sim                   | não                              | após migration/teste       |
| `GET /api/v1/auth/me`                    | sim                    | sim                   | não                              | após sessão de teste       |
| `GET /api/v1/dashboard`                  | sim                    | sim                   | SELECT/paridade dos 8            | sim, condicionado ao build |
| `GET /api/v1/atendimentos/metadados`     | sim                    | sim                   | SELECT/schema                    | sim, condicionado ao build |
| `GET /api/v1/atendimentos/resumo`        | sim                    | sim                   | revisão/SELECT equivalente       | sim, condicionado ao build |
| `GET /api/v1/atendimentos`               | sim                    | sim                   | revisão e schema                 | sim, condicionado ao build |
| `GET /api/v1/atendimentos/{id}`          | sim                    | sim                   | revisão e schema                 | sim, condicionado ao build |
| `POST /api/v1/atendimentos`              | sim                    | sim                   | não, escrita proibida            | após fixture de mutação    |
| `PATCH /api/v1/atendimentos/{id}`        | sim                    | sim                   | não, escrita proibida            | após fixture de mutação    |
| `POST .../assumir`                       | sim                    | sim                   | não, escrita proibida            | após fixture de mutação    |
| `POST .../direcionar`                    | sim                    | sim                   | não, escrita proibida            | após fixture de mutação    |
| `POST .../recusar`                       | sim                    | sim                   | não, escrita proibida            | após fixture de mutação    |
| `POST .../esperas`                       | sim                    | sim                   | não, escrita proibida            | após fixture de mutação    |
| `POST .../retomar`                       | sim                    | sim                   | não, escrita proibida            | após fixture de mutação    |
| `POST .../concluir`                      | sim                    | sim                   | não, escrita proibida            | após fixture de mutação    |
| `POST .../finalizar`                     | sim                    | sim                   | não, escrita proibida            | após fixture de mutação    |
| `POST .../interacoes`                    | sim                    | sim                   | não, escrita proibida            | após fixture de mutação    |
| `GET .../historico`                      | sim                    | sim                   | revisão/SELECT equivalente       | sim, condicionado ao build |
| `GET .../anexos`                         | sim                    | sim                   | revisão/SELECT equivalente       | sim, condicionado ao build |
| `GET .../anexos/{attachmentId}/download` | sim                    | sim                   | não abriu arquivo real           | após teste sanitizado      |
| `POST .../anexos`                        | sim                    | segurança adicional   | não, upload proibido             | após fixture de upload     |
| `DELETE .../anexos/{attachmentId}`       | sim                    | segurança adicional   | não, delete proibido             | após fixture de upload     |
| sete endpoints de lookup                 | sim                    | sim                   | revisão/SELECT equivalente       | sim, condicionado ao build |

Endpoints ainda indisponíveis/provisórios:

- feedback/WhatsApp: indisponível;
- execução de jobs: indisponível por decisão de convivência;
- entrega efetiva de notificações: desabilitada;
- sessões e todas as mutações: implementação corrigida, mas não aprovadas em
  runtime até migration/testes em banco separado.

## 18. Riscos restantes e próximas ações

1. Instalar Node.js 20 de forma explícita e autorizada.
2. Executar `npm install`, lint, typecheck, unitários, build e audit.
3. Corrigir qualquer erro revelado por essas ferramentas antes de deploy.
4. Restaurar snapshot sanitizado em banco separado.
5. Revisar/aplicar `001_api_infrastructure.sql` somente nesse banco.
6. Executar testes de sessão, idempotência, concorrência, estados e anexos.
7. Fazer smoke test das leituras com uma conta de privilégio mínimo.
8. Definir responsabilidade futura de notificações/feedback sem duplicar o PHP.
9. Só então criar a conta definitiva da API e planejar rollout sem worker.

## 19. Checklist final

- [x] Código real em `htdocs/n3ti` analisado
- [x] Banco real consultado somente para leitura
- [x] Banco correto identificado pelo PHP
- [x] Schema, autenticação, permissões e escopo confirmados
- [x] Dashboard e oito queries corrigidos/comparados
- [x] Listagem, detalhe, cards, SLA, histórico, anexos e lookups corrigidos
- [x] Hipóteses incompatíveis removidas
- [x] Nenhum arquivo PHP alterado
- [x] Nenhuma migration executada
- [x] Nenhuma query de escrita executada
- [x] OpenAPI atualizada
- [x] Relatório criado
- [x] Testes possíveis sem Node executados
- [ ] Lint/typecheck/unitários/build executados — bloqueados pela ausência de Node
- [ ] Mutações aprovadas — dependem de banco de teste separado

## 20. Validação executável posterior

Os dois itens pendentes acima foram concluídos no banco separado
`nivel3_api_test`, sem escrita em `nivel3`:

- lint, typecheck, build e OpenAPI: aprovados;
- unitários: 24/24;
- integração: 16/16;
- suíte completa: 40/40;
- testes ignorados: 0;
- `npm audit`: 0 vulnerabilidades após atualizações;
- `npm run dev` e `npm start`: aprovados;
- migrations `api_*`: somente em `nivel3_api_test`;
- confirmação final de tabelas `api_*` em `nivel3`: 0.

Consulte `docs/EXECUTABLE-VALIDATION-REPORT.md` para evidências, correções e
pendências de rollout.
