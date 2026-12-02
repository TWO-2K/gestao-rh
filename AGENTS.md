## Estrutura do sistema

Sistema de recrutamento e seleção (vagas, cadastros, usuários, notificações, desempenho) em Next.js 16 (App Router) + React 19 + Supabase remoto. Ver README.md para stack completo e setup.

- `src/app/(app)/` — rotas autenticadas por área: `vagas`, `cadastros`, `usuarios`, `dashboard`, `desempenho`, `notificacoes`, `configuracoes`.
- `src/app/(auth)/login/` — fluxo de autenticação.
- `src/app/api/cron/notificar-push/` — rota de cron para notificações push (web-push).
- `src/components/<area>/` — componentes espelhando as áreas de `src/app/(app)/`; `src/components/ui/` é shadcn/ui, `src/components/shared/` é cross-area.
- `src/lib/actions/<area>.ts` — Server Actions por área (ex: `vagas.ts`, `usuarios.ts`, `colaboradores.ts`, `cargos.ts`, `unidades.ts`, `notificacoes.ts`, `perfil.ts`, `importar-vagas.ts`, `config.ts`). É aqui que fica a lógica de mutação/regra de negócio chamada pelos componentes. Exceção: `vagas.ts` é só um barrel que reexporta de `src/lib/actions/vagas/` (`solicitar.ts`, `crud.ts`, `status.ts`, `aprovacao.ts`, `assumir.ts`, `historico.ts`, `exportar.ts`, `helpers.ts`) — é lá que fica a lógica real, dividida por responsabilidade.
- `src/lib/supabase/` — clients Supabase: `client.ts` (browser), `server.ts` (RSC/Server Actions), `admin.ts` (service role), `middleware.ts` (refresh de sessão).
- `src/lib/validators/`, `src/lib/data/`, `src/lib/import/` — schemas de validação, data fetching compartilhado e lógica de importação (ex: planilhas de vagas).
- `src/types/` — tipos compartilhados; tipos do banco são gerados via `npm run db:types` (não editar manualmente).
- `supabase/migrations/` — migrations SQL do schema remoto; usar `npm run db:diff` / `db:push` em vez de editar o schema direto no painel.
- Testes: unitários com Vitest em `tests/unit/`, E2E com Playwright.

Regras de negócio relevantes ficam nas Server Actions (`src/lib/actions/`) e nas policies RLS das migrations — ao investigar um comportamento (ex: quem pode criar/editar uma vaga), checar ambos os lugares.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
