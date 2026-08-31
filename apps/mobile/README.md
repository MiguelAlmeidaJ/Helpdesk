# Allterus Mobile

Aplicativo oficial V1 do Allterus para Android e iOS. Consome exclusivamente
a API REST separada; não acessa MariaDB ou PHP diretamente.

## Stack

Expo SDK 54, React Native 0.81, React 19.1, TypeScript strict, Expo Router,
TanStack Query, React Hook Form, Zod, React Native Paper (Material Design 3) e
Expo SecureStore.

## Requisitos e instalação

- Node.js 20.19 ou superior (validado com 24.18.1);
- npm;
- API Allterus executando contra um banco seguro de desenvolvimento;
- Android Studio não é necessário para Expo Go.

```powershell
cd allterus-mobile
npm install
Copy-Item .env.example .env.local
npm run api:generate
```

Configure `.env.local` com um endereço acessível pelo celular:

```env
EXPO_PUBLIC_API_URL=http://192.168.0.10:3000
EXPO_PUBLIC_ENVIRONMENT=development
EXPO_PUBLIC_REQUEST_TIMEOUT_MS=15000
```

Não use `localhost` no celular. Em produção, a API precisa de URL HTTPS pública.

## Execução

```powershell
npx expo start
```

No Expo Go:

1. mantenha celular e servidor na mesma rede;
2. confirme `EXPO_PUBLIC_API_URL`;
3. execute `npx expo start`;
4. escaneie o QR Code;
5. use `npx expo start --tunnel` se a rede bloquear conexão direta.

## Estrutura

- `app/`: rotas, tabs e telas;
- `src/api/`: cliente, queries e tipos gerados;
- `src/auth/`: ciclo da sessão;
- `src/components/`: componentes semânticos;
- `src/features/`: componentes de domínio;
- `src/storage/`: SecureStore;
- `src/theme/`: temas claro, escuro e sistema;
- `tests/`: testes automatizados.

## API, autenticação e cache

`npm run api:generate` gera `src/api/generated/schema.ts` a partir do
`allterus-api/docs/openapi.json`. Não edite esse arquivo.

O access token fica somente em memória. Apenas o refresh token rotativo é gravado
no SecureStore. O cliente central executa um refresh compartilhado, repete a
requisição uma vez e encerra a sessão em falha definitiva.

TanStack Query mantém cache de leitura, paginação e refresh. Mutações nunca são
enfileiradas offline.

## Funcionalidades

- login/restauração/logout/logout-all;
- Dashboard com quatro rankings mensais e quatro trimestrais;
- temas claro e escuro preto/grafite/verde, além do sistema;
- lista com defaults reais, busca, status, paginação e pull-to-refresh;
- criação em quatro etapas e lookups dependentes;
- detalhe, edição, `allowedActions`, conflito, histórico;
- upload, download autenticado/compartilhamento e exclusão de anexos;
- perfil, versão e ambiente.
- RD para colaboradores autorizados: resumo, listagem, cadastro, edição,
  duplicação, exclusão e comprovantes PDF.

## Sistema visual

A interface usa React Native Paper 5 com Material Design 3, tema Allterus claro
e escuro e os mesmos componentes em Expo Go, Android e iOS. O redesign inclui
cards elevados, campos outlined, busca, chips, segmented controls, indicadores,
stepper de criação, hierarquia tipográfica e estados de interação acessíveis.

O `@expo/ui` não é usado: no Expo SDK 54 ele exige development build e não está
disponível no Expo Go, que faz parte do fluxo de desenvolvimento deste projeto.

## Qualidade

```powershell
npm run lint
npm run typecheck
npm test
npx expo-doctor
```

Os resultados detalhados estão em `docs/APP-IMPLEMENTATION-REPORT.md`.

## Development build e produção

`app.config.ts` e `eas.json` estão preparados. O identificador
`br.com.nivel3ti.helpdesk` é definitivo nas lojas e deve ser mantido nos
certificados e builds.

Antes da produção, confirme URL HTTPS, CORS, secrets, política de anexos, bundle
IDs e permissões. Para problemas de conexão, teste `/health` pelo navegador do
celular e confirme firewall/porta. Para limpar o cache do Metro, use
`npx expo start --clear`.
