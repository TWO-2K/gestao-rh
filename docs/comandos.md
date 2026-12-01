# Comandos do projeto

## Desenvolvimento

```
npm run dev
```
Roda em modo dev na porta 3000 (hot reload).

## Produção local

```
npm run build
npm run start -- -p 3001
```
Builda e serve a versão de produção na porta 3001 (deixa a 3000 livre para o `dev`). Rode `build` de novo sempre que alterar `.env.local` ou o código.

## Banco de dados (Supabase)

```
npm run db:push
```
Aplica as migrations no banco remoto (`supabase db push --remote`) e regenera os tipos TypeScript.

```
npm run db:diff
```
Mostra o diff entre o schema local e o remoto.

```
npm run db:migrations
```
Lista as migrations aplicadas no remoto.

```
npm run db:types
```
Regenera só os tipos do banco (já é chamado automaticamente pelo `db:push`).

## Testes

```
npm run test:unit
```
Roda os testes unitários (Vitest) uma vez.

```
npm run test:unit:watch
```
Roda os testes unitários em modo watch.

```
npm run test:e2e
```
Roda os testes end-to-end (Playwright).

```
npm run test:e2e:ui
```
Roda os testes e2e com a interface do Playwright (modo visual/debug).

## Lint

```
npm run lint
```
