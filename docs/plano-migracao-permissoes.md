# Migrar de "papel" único para permissões granulares por módulo

Migra o eixo de autorização do sistema de uma coluna única de enum (`profiles.papel`) para um
modelo de permissões granulares por módulo (`permissoes` + `profile_permissoes`), sem quebrar
nada em uso. Etapas ordenadas por nível de risco crescente; cada etapa só avança depois da
anterior verificada.

## Contexto

Hoje `profiles.papel` é uma coluna única de enum (`diretoria | recrutador | gestor | admin |
gerente | coordenador_rh`) e é o único eixo de autorização do sistema: toda função de RLS
(`fn_is_admin()`, `fn_is_recrutador()`, `fn_is_coordenador_rh()`, `fn_is_gerente_da_unidade()`),
toda policy, toda Server Action (`exigirAdmin`, `exigirRecrutador`, `exigirCoordenadorRH`,
`exigirGerenteDaUnidade`) e toda tela (sidebar, `/cadastros`, `/dashboard`, `/desempenho`,
`/vagas`) decide o que mostrar/permitir comparando essa única string.

Isso tem dois problemas:

1. **Não escala para múltiplos módulos.** Um usuário não pode ter acesso a RH e a um futuro
   módulo de DP/Financeiro ao mesmo tempo — só existe um `papel`, e cada módulo novo exigiria
   inventar mais valores de enum e mais funções `fn_is_*`.
2. **Não é granular.** Hoje "recrutador" é tudo-ou-nada. Não dá pra dar a alguém só
   "aprovar vaga" sem dar todo o resto do papel.

A regra já existente (quem pode aprovar vaga, editar cadastro etc.) **não é recriada** — ela
passa a checar uma permissão (dado) em vez de um valor fixo de enum (código). Um "papel" novo
passa a ser só uma combinação de linhas numa tabela, não uma função nova.

A investigação (agente de exploração, 2026-12-04) confirmou o tamanho real do acoplamento
atual: 6 valores de enum, ~10 funções SQL de autorização, ~15 policies RLS, **3
implementações duplicadas e inconsistentes de `exigirAdmin`** (uma inclui `diretoria`, outra
não — `src/lib/actions/usuarios.ts`, `src/lib/actions/notificacoes.ts`,
`src/lib/actions/vagas/helpers.ts`), e pelo menos 7 telas que reimplementam sua própria
combinação booleana de `papel` (`app-sidebar.tsx`, `cadastros/page.tsx`,
`configuracoes/page.tsx`, `dashboard/page.tsx`, `desempenho/page.tsx`, `vagas/page.tsx`,
`usuarios/page.tsx`).

## Modelo novo

### Tabelas

```sql
-- Catálogo fixo de permissões existentes no sistema (seed via migration, não via UI)
create table public.permissoes (
  id text primary key,       -- ex: 'rh.vagas.criar', 'rh.vagas.aprovar_gerente', 'rh.admin'
  modulo text not null,      -- ex: 'rh', 'dp', 'financeiro' — só agrupamento/exibição
  descricao text not null
);

-- Vínculo N:N entre profile e permissão
create table public.profile_permissoes (
  profile_id uuid not null references public.profiles(id) on delete cascade,
  permissao_id text not null references public.permissoes(id),
  primary key (profile_id, permissao_id)
);

-- Marca o superusuário real do sistema — bypassa qualquer checagem de permissão,
-- inclusive em módulos futuros, sem precisar de seed/backfill por módulo novo.
alter table public.profiles
  add column is_superadmin boolean not null default false;
```

`modulo` fica só como metadado de exibição/agrupamento — a checagem em si nunca filtra por
módulo, só por `permissao_id`. Um módulo novo (ex: Financeiro) não exige nenhuma mudança de
schema, só `insert` de novas linhas em `permissoes`.

`is_superadmin` é independente de `papel` e sobrevive ao drop da coluna `papel` na Etapa D2 —
é a única forma de bypass no modelo novo. Nenhuma outra permissão, inclusive `rh.admin`, dá
acesso automático a módulos futuros.

### Função de checagem única (substitui a lógica interna de todas as `fn_is_*`)

```sql
create or replace function public.fn_has_permissao(p_permissao_id text)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.is_superadmin
  )
  or exists (
    select 1 from public.profile_permissoes pp
    where pp.profile_id = auth.uid() and pp.permissao_id = p_permissao_id
  );
$$;
```

O bypass de `is_superadmin` é checado primeiro: um superadmin passa em qualquer
`p_permissao_id`, inclusive um que ainda não existe em `permissoes` (módulo futuro), sem
precisar de nenhuma linha em `profile_permissoes`.

Toda policy/função que hoje faz `fn_is_admin()`, `fn_is_recrutador()` etc. **mantém o mesmo
nome e assinatura** — só troca o corpo interno para chamar `fn_has_permissao('rh.admin')`,
`fn_has_permissao('rh.vagas.recrutar')` etc. Isso é o que garante zero mudança nos call sites
de SQL (policies, triggers) durante a migração.

### Decisões resolvidas

1. **`admin` é superusuário real; `diretoria` é usuário comum que recebe permissões.**
   - `admin` → `is_superadmin = true`. Bypassa qualquer `fn_has_permissao(...)`, inclusive em
     módulos futuros (ex: Financeiro), sem precisar de seed/backfill adicional quando esses
     módulos forem criados.
   - `diretoria` → continua sem ser superadmin. Recebe `rh.vagas.aprovar_diretoria`
     via `profile_permissoes`, igual a qualquer outro papel — sujeito a checagem permissão por
     permissão. **Não** ganha acesso automático a um módulo novo; alguém precisa inserir
     explicitamente as permissões desse módulo para ele. `rh.admin` **não** é mais concedido a
     nenhum papel comum — seu único uso correto é como sinônimo de superadmin, já coberto por
     `is_superadmin` (ver "Correção A2 (nº2)" mais abaixo).
   - Isso corrige a inconsistência de hoje (diretoria tratado como admin em algumas telas e
     não em outras) na direção de "diretoria não é superusuário", não na direção oposta.
2. **Convenção de nomenclatura**: `modulo.recurso.acao` (ex: `rh.vagas.aprovar_gerente`,
   `rh.admin`).
3. **UI de atribuição**: manter "papel" como um preset na tela de usuários (UX igual à de
   hoje), mas o preset marca um conjunto de permissões por baixo em `profile_permissoes` (ou,
   no caso do preset "admin", marca `is_superadmin = true`). Granularidade fina (editar
   permissão individual) fica para uma fase posterior.
4. **`profiles.papel` só é removido na Etapa D2**, depois de confirmado por grep que nada mais
   lê a coluna — mesmo padrão cauteloso das Etapas 0-4 de `plano-migracao-colaboradores.md`.
   `is_superadmin` não é afetada por essa remoção.

**Nota — efeito sobre notificações**: `src/lib/actions/notificacoes.ts:7-20` tem uma
implementação de `exigirAdmin()` que hoje checa `profile?.papel !== "admin"`, ou seja, já
bloqueia `diretoria` (só `admin` passa). Com a decisão acima, esse comportamento **não muda**
depois da Etapa B2: `diretoria` continua sem acesso a essa rota, porque não é superadmin nesse
modelo. Vale confirmar isso explicitamente na validação da Etapa B2, para não ser confundido com
regressão.

### Mapeamento inicial dos 6 papéis → permissões (seed/backfill)

| Papel atual | Resultado no modelo novo |
|---|---|
| `admin` | `is_superadmin = true` (sem linha em `profile_permissoes`) |
| `diretoria` | `rh.vagas.aprovar_diretoria` (via `profile_permissoes`, não é superadmin; **não** recebe `rh.usuarios.gerenciar` nem `rh.admin` — hoje só `vagas/helpers.ts#exigirAdmin` trata diretoria como admin, e só para aprovar vaga; as demais checagens de admin bloqueiam diretoria) |
| `recrutador` | `rh.vagas.recrutar`, `rh.cadastros.editar` |
| `coordenador_rh` | `rh.vagas.aprovar_rh` |
| `gerente` | `rh.vagas.aprovar_gerente` |
| `gestor` | `rh.vagas.solicitar` |

## Nível 1 — Infra (aditivo, zero risco)

**Etapa A1 — Schema novo** ✅ aplicada em produção em 2026-12-04
- Migration criando `permissoes` e `profile_permissoes`.
- Migration adicionando a coluna `profiles.is_superadmin boolean not null default false`.
- Seed do catálogo inicial (tabela de mapeamento acima).
- `rh.vagas.aprovar_diretoria` foi adicionada depois, pela "Correção A2 (nº2)" abaixo — não fez
  parte do seed original desta etapa.

**Rollback A1**: migration inversa remove primeiro os vínculos e as duas tabelas novas, e
remove a coluna `is_superadmin` de `profiles`, incluindo policies/funções auxiliares criadas
nesta etapa, se houver. Só pode ser aplicada antes de qualquer etapa que passe a depender
delas. Como é aditiva, não altera `profiles.papel` nem os dados de autorização em uso.

**Etapa A2 — Backfill** ✅ aplicada em produção em 2026-12-04
- Para cada `profile` com `papel = 'admin'`, setar `is_superadmin = true` (sem inserir em
  `profile_permissoes`).
- Para os demais papéis (incluindo `diretoria`), inserir as permissões equivalentes ao `papel`
  atual em `profile_permissoes`, sem tocar `is_superadmin`.
- Nada no app lê essas tabelas/coluna ainda — puramente aditivo, app continua 100% igual.

**Rollback A2**: remover apenas os vínculos criados pelo backfill e reverter `is_superadmin`
para `false` nos profiles que o backfill marcou, sem apagar o catálogo nem vínculos/flags que
eventualmente tenham sido atribuídos depois por outro fluxo. Antes do backfill, registrar seu
conjunto de linhas e de profiles marcados como superadmin (ou usar um marcador de origem na
migration) para que a reversão não dependa de inferir o que pertencia a ele.

**Correção A2 — diretoria não recebe `rh.usuarios.gerenciar`** ✅ aplicada em produção em
2026-12-04
- O backfill original (migration `20261204080000`) deu `rh.admin` **e**
  `rh.usuarios.gerenciar` para `diretoria`, seguindo a tabela de mapeamento. Mas o código real
  hoje distingue dois escopos de "admin": `vagas/helpers.ts#exigirAdmin` libera `admin` **e**
  `diretoria` (aprovação de vaga, notificações administrativas), enquanto
  `usuarios.ts#exigirAdmin` libera **só** `admin` (diretoria não cria/edita/redefine senha de
  usuário — ver comentário em `usuarios.ts:13-14`).
- Se a Etapa B2 trocasse `usuarios.ts#exigirAdmin` por `temPermissao(profile, 'rh.admin')` sem
  essa correção, diretoria passaria a poder gerenciar usuários — regressão de permissão, não
  prevista pelo plano original.
- Migration `20261204090000_permissoes_fix_diretoria.sql` remove apenas o vínculo
  `rh.usuarios.gerenciar` dos profiles `diretoria`. `rh.admin` permanece. Nenhum outro papel é
  afetado.
- Nada no app lê `profile_permissoes` ainda, então isso continua sendo puramente aditivo/dados
  — zero mudança de comportamento visível até a B2.

**Correção A2 (nº2) — diretoria usa `rh.vagas.aprovar_diretoria`, não `rh.admin`** ✅ aplicada
em produção em 2026-12-04
- A A2 original deu `rh.admin` para diretoria, seguindo a tabela de mapeamento. Mas conferindo
  o código real, a equivalência "admin = diretoria" existe só em **um** lugar:
  `vagas/helpers.ts#exigirAdmin`, usado apenas por `vagas/aprovacao.ts` (aprovação de vaga).
  Todas as outras checagens de admin do sistema (`usuarios.ts#exigirAdmin`,
  `notificacoes.ts#exigirAdmin`, `config.ts` — alterar logo —, `configuracoes/page.tsx`,
  `usuarios/page.tsx`) liberam **só** `papel === 'admin'`, sem diretoria.
- `rh.admin` como nome sugere poder geral de admin, mas o poder real de diretoria é só aprovar
  vaga numa etapa específica. Se o B2 usasse `rh.admin` como critério em qualquer uma dessas
  outras checagens, diretoria ganharia acesso indevido (trocar logo, configurar notificações,
  gerenciar usuários) no momento do deploy — regressão de permissão.
- Migration `20261204100000_permissoes_fix_diretoria_admin.sql` cria a permissão
  `rh.vagas.aprovar_diretoria` (mesmo padrão de `rh.vagas.aprovar_rh` / `rh.vagas.aprovar_gerente`),
  vincula aos profiles `diretoria` e remove o vínculo `rh.admin` deles. `rh.admin` deixa de ser
  concedido a qualquer papel comum — seu único uso correto passa a ser como sinônimo de
  superadmin, já coberto por `is_superadmin`. Rollback em
  `supabase/rollbacks/20261204100000_rollback_permissoes_fix_diretoria_admin.sql`.
- Nada no app lê `profile_permissoes` ainda — puramente aditivo/dados, zero mudança de
  comportamento visível até a B2.

**Etapa A3 — Helper único no app** ✅ feita em 2026-12-04 (código, sem migration/push)
- Criado `src/lib/auth/permissoes.ts` com `exigirPermissao(permissao)` e
  `temPermissao(profile, permissao)`. `temPermissao` dá bypass para `is_superadmin`; senão,
  checa `profile_permissoes`. `exigirPermissao` segue o mesmo formato `{ error }` dos
  `exigirAdmin`/`exigirRecrutador` existentes em `vagas/helpers.ts`, para facilitar a troca na
  Etapa B2.
- Ainda não é chamado por ninguém em produção — só criado; typecheck (`tsc --noEmit`) passou
  limpo. Nenhum comportamento do app muda.

**Rollback A3**: reverter o commit/deploy que adicionou o helper; não há alteração no banco.

**Verificação**: query confirmando que todo `profile` tem as permissões esperadas para o seu
`papel` atual. Nenhum comportamento do app mudou.

## Nível 2 — Trocar o motor de autorização (um ponto por vez)

**Etapa B1 — Funções SQL (RLS)**
- Trocar o corpo de `fn_is_admin`, `fn_is_recrutador`, `fn_is_coordenador_rh`,
  `fn_is_gerente_da_unidade` para chamar `fn_has_permissao(...)`, mantendo nome/assinatura.
- Trocar os 2 pontos de policy inline (`vagas_insert_bloquear_gerente`,
  `cadastros_write_recrutador`).
- Uma função por vez; testar cada troca isoladamente (login com cada papel, confirmar que
  RLS continua permitindo/bloqueando exatamente igual) antes de ir para a próxima.

**Rollback B1**: para cada migration aplicada, manter uma migration inversa com as definições
vigentes imediatamente antes da troca (corpos das funções e expressões das policies). Em caso
de divergência, reaplicar essas definições para voltar as verificações a `profiles.papel`,
mantendo `permissoes` e `profile_permissoes` intactas. Reverter uma função/policy por vez se
somente aquela troca causou o problema; não avançar enquanto a validação não passar.

**Etapa B2 — Server Actions**
- Trocar as 4 implementações duplicadas de `exigirAdmin` (`usuarios.ts`, `notificacoes.ts`,
  `config.ts`, `vagas/helpers.ts`) e `exigirRecrutador`/`exigirCoordenadorRH`/
  `exigirGerenteDaUnidade` (`vagas/helpers.ts`) para usar o helper único da Etapa A3.
- **Atenção à distinção**: `usuarios.ts`, `notificacoes.ts`, `config.ts` (e as checagens
  equivalentes em `configuracoes/page.tsx` e `usuarios/page.tsx`, na Etapa C2) devem virar
  checagem direta de `profile.is_superadmin` — **sem** passar por `temPermissao`, já que
  diretoria nunca deve acessá-las. Só `vagas/helpers.ts#exigirAdmin` vira
  `temPermissao(profile, 'rh.vagas.aprovar_diretoria')` (admin continua passando pelo bypass de
  `is_superadmin`). Usar `rh.admin` em qualquer uma dessas checagens seria a regressão descrita
  na "Correção A2 (nº2)".

**Rollback B2**: reverter o deploy/commit das Server Actions para as verificações anteriores
baseadas em `papel`. As tabelas novas permanecem no banco e as funções SQL de B1 podem continuar
ativas, pois o backfill mantém as permissões equivalentes; se o problema estiver na autorização
SQL, executar também o rollback B1 correspondente antes de voltar a liberar o tráfego.

**Verificação**: para cada função trocada, teste funcional real com usuário de cada papel
atual — comportamento deve ser idêntico ao de antes da troca.

## Nível 3 — UI

**Etapa C1 — Formulários de usuário**
- Ajustar `novo-usuario-form.tsx` / `editar-usuario-dialog.tsx` para, ao salvar um "papel"
  (preset), gravar as permissões correspondentes em `profile_permissoes`. Até D2, manter também
  `profiles.papel` atualizado (dual-write), para que o código anterior continue sendo um
  caminho de retorno válido.

**Rollback C1**: reverter o deploy para o formulário anterior e manter `profiles.papel` como
fonte de leitura. Como houve dual-write, alterações de preset feitas durante a etapa já estão
refletidas nessa coluna. Manter as tabelas novas; não apagar permissões, pois o motor SQL pode
continuar usando-as.

**Etapa C2 — Telas que comparam `papel` diretamente**
- Atualizar as 7 telas (`app-sidebar.tsx`, `cadastros/page.tsx`, `configuracoes/page.tsx`,
  `dashboard/page.tsx`, `desempenho/page.tsx`, `vagas/page.tsx`, `usuarios/page.tsx`) para
  checar permissão via helper em vez de string de papel — corrige de passagem a inconsistência
  do `coordenador_rh` tratado como admin só em `desempenho/page.tsx`.

**Rollback C2**: reverter o deploy das telas para a versão anterior que consulta `papel`. A
coluna permanece disponível até D2 e C1 a mantém sincronizada, então o retorno não exige
reconstruir dados.

**Verificação**: criar um usuário de teste com uma combinação de permissões que hoje não
existe como "papel" (ex: só `rh.vagas.aprovar_gerente` sem `rh.vagas.solicitar`) e confirmar
que o sistema respeita exatamente essa combinação.

## Nível 4 — Descomissionar o modelo antigo

**Etapa D1 — Confirmação**
- Grep por `papel_usuario` / `.papel` em `src/` e `supabase/migrations/` ativas — deve
  retornar zero (fora de migrations antigas, que não se tocam).

**Etapa D2 — Drop**
- Dropar a coluna `profiles.papel` e o enum `papel_usuario`.

**Pré-condição e rollback D2**: antes do drop, criar e validar um snapshot persistente de
`profiles.id` + `profiles.papel` (incluindo `is_superadmin`, já que `admin` virou esse flag e
não uma linha em `profile_permissoes`) e mantê-lo até o fim do período de observação. Preparar uma migration
inversa que recria o enum e a coluna, restaura os valores do snapshot e restaura as funções/
policies que dependam de `papel`, se houver. Se D2 apresentar problema, reverter também o deploy
da aplicação para a última versão compatível com a coluna e executar essa migration inversa.
Não apagar o snapshot nem encerrar a possibilidade de rollback até validar produção e confirmar
que não há mais necessidade de retorno. Se o snapshot estiver incompleto, D2 não pode ser
aplicada.

**Verificação**: suíte de testes + checagem manual de cada tela/ação crítica antes do drop;
drop só depois de D1 confirmado limpo.

## Status

Nenhuma etapa antes de D2 remove ou altera o comportamento já existente — `profiles.papel`
continua válido e funcional em paralelo até a Etapa D2.

## Regras de rollback e avanço

- Cada migration de alteração deve ter seu script inverso em `supabase/rollbacks/`, revisado e
  validado por dry-run antes da aplicação em produção, seguindo o padrão de
  `plano-migracao-colaboradores.md`.
- Guardar os artefatos/definições da versão anterior do app e do banco junto da etapa. Em falha,
  interromper o avanço, voltar primeiro o deploy incompatível e depois aplicar o rollback de
  banco correspondente, respeitando dependências entre etapas.
- Validar o estado após cada reversão (acesso por papel, RLS e ações críticas) antes de retomar
  o tráfego normal. Não remover dados de permissões durante rollback de B/C: eles são aditivos e
  necessários caso parte do motor novo continue em uso.
- D2 é a única etapa que remove a fonte antiga; só pode ocorrer com snapshot restaurável e
  rollback pronto. Se uma etapa não tiver rollback testado, ela não deve ser aplicada.

- [ ] Nível 1 — Infra
- [ ] Nível 2 — Motor de autorização
- [ ] Nível 3 — UI
- [ ] Nível 4 — Descomissionar
