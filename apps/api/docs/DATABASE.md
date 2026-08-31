# Banco, migrations e convivência

O PHP identifica `nivel3` como o banco principal em `all/conect.php`, usando PDO
MySQL, charset `utf8` e timezone `-03:00`. A inspeção confirmou MariaDB
10.4.32. Credenciais do sistema existente não são reproduzidas aqui.

A API deve operar com uma conta própria de privilégio mínimo, nunca com `root`.
Essa conta precisa de leitura nas tabelas legadas usadas e, quando a implantação
for autorizada, somente as escritas necessárias nos fluxos da API.

As tabelas novas versionadas são:

- `api_sessions`: refresh rotativo e revogação;
- `api_idempotency_keys`: deduplicação de mutações;
- `api_outbox_events`: intenção transacional de notificação.

`migrations/001_api_infrastructure.sql` referencia a chave real
`usuarios(user_id)`. A migration não foi executada no banco atual.

O atendimento não tem `updated_at` nem versão monotônica. Por isso a API deriva
uma versão CRC32 dos campos mutáveis e combina `SELECT ... FOR UPDATE` com
compare-and-set de status. Uma coluna monotônica seria preferível, mas exige
migration futura coordenada com o PHP.

Testes de criação, edição, estados, anexos, sessão, idempotência e outbox devem ser
feitos em snapshot sanitizado e descartável. O banco real só pode ser usado para
integração de leitura.
