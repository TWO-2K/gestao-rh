# Gestão de RH

Sistema de recrutamento e seleção para acompanhar vagas, cadastros, usuários, notificações e indicadores das unidades do grupo.

## Stack

- Next.js 16.4.6 com App Router e React 19
- TypeScript, Tailwind CSS 4 e componentes shadcn/ui
- Supabase remoto para autenticação, banco PostgreSQL, políticas RLS e atualizações em tempo real
- Vitest para testes unitários e Playwright para fluxos ponta a ponta

## Requisitos

- Node.js compatível com Next.js 16
- npm
- Acesso ao projeto Supabase remoto
- Supabase CLI para operações de schema e migrations

## Configuração

1. Instale as dependências:

   ```bash
   npm install
   ```

2. Crie `.env.local` na raiz com as credenciais do projeto remoto, disponíveis nas configurações do projeto Supabase:

   ```dotenv
   NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=<publishable-or-anon-key>
   SUPABASE_SERVICE_ROLE_KEY=<service-role-key>
   ```

   Mantenha a chave `service_role` apenas no servidor e nunca a compartilhe ou versione. Para notificações push, configure também as variáveis VAPID descritas em `.env.production.example`.

3. Para operações da CLI, autentique e vincule o repositório ao projeto remoto:

   ```bash
   npx supabase login
   npx supabase link --project-ref <project-ref>
   ```

4. Inicie a aplicação:

   ```bash
   npm run dev
   ```

   Acesse [http://localhost:3000](http://localhost:3000). A aplicação roda localmente, mas conecta-se ao Supabase remoto configurado em `.env.local`.

## Comandos

| Comando | Uso |
| --- | --- |
| `npm run dev` | Inicia o Next.js em modo de desenvolvimento |
| `npm run build` | Gera o build de produção |
| `npm run start` | Inicia o build de produção |
| `npm run lint` | Executa o ESLint |
| `npm run test:unit` | Executa os testes unitários com Vitest |
| `npm run test:unit:watch` | Executa Vitest em modo interativo |
| `npm run test:e2e` | Executa os fluxos Playwright com servidor de produção |
| `npm run test:e2e:ui` | Abre a interface do Playwright |
| `npm run db:push` | Aplica migrations no projeto Supabase remoto vinculado |
| `npm run db:diff` | Compara o schema e gera uma diferença usando o projeto remoto |
| `npm run db:migrations` | Lista o estado das migrations remotas |
| `npm run db:types` | Gera os tipos TypeScript do projeto remoto vinculado |

Os comandos `db:*` podem consultar ou alterar o banco remoto. Revise migrations antes de aplicá-las.

`db:types` grava em `src/types/database.generated.ts`. O arquivo `src/types/database.ts` reexporta os tipos gerados e mantém aliases usados pela aplicação; não o substitua pelo resultado do gerador.

## Organização do projeto

```text
src/
  app/          Rotas, layouts e endpoints do Next.js
  components/   Componentes agrupados por domínio, layout e UI
  hooks/        Hooks reutilizáveis
  lib/          Ações, consultas, integrações, validações e utilitários
  types/        Tipos compartilhados e do banco
tests/
  unit/         Testes unitários
  e2e/          Fluxos de ponta a ponta
supabase/
  migrations/   Histórico versionado do schema do banco
```

As rotas ficam em `src/app/(app)` e `src/app/(auth)`. Os parênteses agrupam rotas sem fazer parte da URL.

## Notas

- `.env.local` é apenas o arquivo local de configuração da aplicação; as credenciais nele devem apontar ao Supabase remoto.
- Utilize apenas as contas e os dados já configurados no projeto remoto; não crie usuários de demonstração por seed.
- A visão de produto e o histórico de fases estão em [`docs/plano-implementacao.md`](docs/plano-implementacao.md).
