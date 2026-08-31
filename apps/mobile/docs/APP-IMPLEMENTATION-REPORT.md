# Relatório de implementação do aplicativo

Data: 30/07/2026

## Resultado

Foi criada a V1 oficial em `allterus-mobile/`, separada da API, do PHP legado e
do MariaDB. Nenhum arquivo em `allterus-api/`, `C:\xampp\htdocs\n3ti` ou no banco
foi alterado durante esta implementação.

A base usa Expo SDK 54, React Native 0.81.5, React 19.1 e TypeScript strict. O
SDK 54 foi mantido para permitir a validação em aparelho físico pelo Expo Go
disponível no momento.

## Rotas e funcionalidades

- `/(auth)/login`: login com validação, senha visível/oculta e erros da API;
- `/(app)/(tabs)/dashboard`: rankings mensal e trimestral de TI, DevOps, MKT e QA;
- `/(app)/(tabs)/atendimentos`: busca, quatro status padrão, paginação e refresh;
- `/(app)/atendimentos/novo`: criação em quatro etapas com lookups dependentes;
- `/(app)/atendimentos/[id]`: SLA, dados, `allowedActions`, histórico e anexos;
- `/(app)/atendimentos/editar`: campos editáveis e controle de versão;
- `/(app)/perfil`: usuário, tema, ambiente, logout e logout global.

As ações de atendimento são exibidas exclusivamente a partir de
`allowedActions`. As mutações enviam `version` e `Idempotency-Key`, preservam o
formulário em falha e mostram conflito de concorrência.

## Integração e segurança

Os tipos são gerados com `openapi-typescript` a partir de
`allterus-api/docs/openapi.json`. O contrato contém referências reutilizáveis
`components/x-*` que a ferramenta não declara; por isso
`contract-extensions.d.ts` complementa apenas essas extensões, sem edição manual
do arquivo gerado. Respostas sem schema de conteúdo na OpenAPI usam envelopes
mínimos de runtime identificados em `src/api/queries.ts`.

O access token existe somente em memória. Em Android/iOS, somente o refresh token
rotativo é persistido no SecureStore. No alvo web de validação, onde SecureStore
não está disponível, o refresh token usa fallback volátil em memória e não
persiste após recarregar a página. Senha e access token nunca são gravados.

O cliente central inclui timeout, erros tipados, cancelamento, um único refresh
compartilhado, somente uma repetição e encerramento seguro da sessão.

A listagem foi ajustada ao contrato real: como `status` aceita um único inteiro e
a paginação usa `page`, os quatro status padrão são consultados em paralelo e
mesclados sem duplicatas. Nenhum valor separado por vírgula ou cursor inexistente
é enviado.

## Validação real

A API foi iniciada em `127.0.0.1:3105` contra o banco isolado
`nivel3_api_test`. A navegação foi automatizada no Microsoft Edge headless com
viewport de 390 × 844, usando o usuário sintético das fixtures de integração.
Nenhuma mutação de negócio foi disparada.

Passaram pelo navegador, com respostas reais:

| Fluxo                                          | Resultado |
| ---------------------------------------------- | --------- |
| login, token e `/auth/me`                      | aprovado  |
| Dashboard claro                                | aprovado  |
| lista com quatro status e paginação contratual | aprovado  |
| detalhe, histórico, anexos e `allowedActions`  | aprovado  |
| perfil e troca para tema escuro                | aprovado  |
| Dashboard escuro                               | aprovado  |
| primeira etapa da criação                      | aprovado  |
| erros de console/rede durante o roteiro        | zero      |

As evidências visuais estão em `tests/visual/`:

- `01-login.png`;
- `02-dashboard-light.png`;
- `03-atendimentos.png`;
- `04-detalhe.png`;
- `05-novo.png`;
- `06-perfil.png`;
- `07-dashboard-dark.png`.

## Qualidade

Ambiente: Node.js 24.18.1 e npm 11.16.0.

| Verificação            | Resultado                     |
| ---------------------- | ----------------------------- |
| `npm run api:generate` | aprovado                      |
| `npm run format:check` | aprovado                      |
| `npm run lint`         | aprovado, zero erros          |
| `npm run typecheck`    | aprovado                      |
| `npm test`             | 2 suítes e 5 testes aprovados |
| `npx expo-doctor`      | 18/18 checks aprovados        |

Os testes cobrem formatação de data/SLA, chave de idempotência, status
desconhecido, indicador textual de SLA e componentes semânticos.

`npm audit --omit=dev` ainda relata 45 vulnerabilidades transitivas
(10 moderadas e 35 altas, zero críticas) na árvore fixada do Expo SDK 54. Não foi
aplicado `npm audit fix --force`, pois a correção proposta exige saltos de versões
do Expo/React Native incompatíveis com a meta atual de Expo Go. Isso deve ser
reavaliado na migração planejada de SDK.

## Identidade visual

O login usa preto/grafite, verde `#65F58D` e wordmark oficial. O tema claro usa
superfícies claras e azul funcional; o escuro usa preto/grafite e verde nos
elementos ativos. A lista troca a tabela desktop por cards adequados ao celular.

Em 31/07/2026 a interface foi redesenhada com React Native Paper 5 e Material
Design 3. Foram aprimorados login, navegação, Dashboard, busca e filtros,
cards de atendimento, detalhe, stepper de criação, edição, lookups e perfil. A
biblioteca foi escolhida por funcionar com uma implementação única no Expo Go,
Android e iOS. O `@expo/ui` do SDK 54 foi avaliado e removido porque exige
development build e está em estágio alpha.

Assets copiados sem alteração de `C:\xampp\htdocs\n3ti\img`:

- `Icon_Allt_v2.png` → `assets/images/allterus-icon.png`;
- `LogoW_Allt_v2.png` → `allterus-wordmark-light.png`;
- `LogoB_Allt_v2.png` → `allterus-wordmark-dark.png`;
- `Logo N3.png` → `nivel3-signature.png`.

## Pendências antes de publicar

- manter `br.com.nivel3ti.helpdesk` como package e bundle identifier;
- configurar URL HTTPS definitiva, CORS e firewall;
- validar em um aparelho real o teclado, safe area, picker, câmera e compartilhamento;
- executar mutações funcionais completas em um banco descartável;
- gerar e validar o APK/AAB ou development build;
- documentar na OpenAPI os schemas de respostas ainda sem `content`;
- definir uma ação contratual distinta para excluir anexo; hoje a UI segue a
  permissão `attach` usada pelo backend;
- reavaliar dependências transitivas na próxima atualização do Expo SDK;
- recuperação de senha não foi exibida porque não existe endpoint correspondente
  na OpenAPI.
