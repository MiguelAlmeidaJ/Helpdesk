# Conexão com o banco real

Data da ativação local: 31/07/2026.

## Estado atual

- A API local aponta para o schema real `nivel3` em `127.0.0.1`.
- `OUTBOX_ENABLED=false`: a API não executa um segundo worker de notificações ou jobs.
- `BUSINESS_WRITES_ENABLED=true`: mutações autenticadas estão habilitadas.
- Nenhuma mutação de atendimento foi executada durante a ativação no banco real.

## Infraestrutura adicionada

Foram criadas somente estas tabelas novas, sem alteração das tabelas legadas:

- `api_sessions`;
- `api_idempotency_keys`;
- `api_outbox_events`.

As tabelas legadas `atendimentos`, `interatividade`, `espera`, `concluido`,
`documentos` e `imagens` não tiveram estrutura nem registros alterados pela
ativação.

## Paridade de escrita

As mutações foram confrontadas novamente com `C:\xampp\htdocs\n3ti\atd\atd_detalhe.php`
e com a distribuição atual do banco real. A API preserva:

- as colunas e os códigos de status usados pelo PHP;
- opcionais legados gravados como `0`, quando esse é o formato do formulário web;
- os valores padrão de recorrência enviados pelo formulário web;
- `id_melhorias=0` nas esperas criadas pelo fluxo atual;
- previsão obrigatória de espera e as causas aceitas pelo formulário;
- `concluido_prev=NULL`, reproduzindo o comportamento atual do formulário web;
- tipos e textos legados de `interatividade`, inclusive nomes anterior/novo na edição;
- caminhos de documentos no formato `../uploads/<arquivo>`;
- timezone de sessão `-03:00`.

A API acrescenta proteção transacional, lock do atendimento, comparação de versão
e chave de idempotência. Esses controles não mudam o formato legado; impedem
duplicidade e sobrescrita concorrente.

## Responsabilidades que permanecem no PHP

Jobs de agendamento, recorrência, retorno automático, e-mail, WhatsApp e feedback
continuam sob responsabilidade do sistema PHP. O worker da API permanece
desabilitado para evitar processamento duplicado.

## Validação

- banco real: conexão e consultas somente leitura;
- banco isolado `nivel3_api_test`: 24 testes unitários e 16 testes de integração;
- concorrência, idempotência, criação, edição, transições, histórico e anexos;
- TypeScript, ESLint, build e contrato OpenAPI aprovados;
- aplicativo: testes, TypeScript, ESLint e Expo Doctor aprovados.
