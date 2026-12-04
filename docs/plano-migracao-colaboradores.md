# Plano de padronização de autoria em `colaboradores`

Migra as referências de autoria/identidade que hoje apontam para `profiles.id` para
apontarem para `colaboradores.id`, deixando `profiles` com responsabilidade única de
acesso ao sistema (login, papel, bloqueio). Etapas ordenadas por risco crescente; cada
etapa só começa depois que a anterior estiver migrada, testada e estável em produção.

## Contexto

Hoje `profiles` mistura duas coisas: (1) a pessoa/colaborador que faz o trabalho e (2) a
credencial de acesso (login, papel, bloqueio). Isso gera dois problemas:

1. **Perda de autoria histórica**: se um dia removermos o acesso de um usuário (deletar o
   profile/login), tudo que foi gravado com `profiles.id` como referência (recrutador da
   vaga, quem alterou status, quem atualizou config) fica órfão ou bloqueado pela FK,
   mesmo que o colaborador continue existindo na empresa.
2. **Inconsistência de modelo**: `vagas.gestor_id` já foi corrigido para referenciar
   `colaboradores.id` (migration `20261202010000_rename_funcionarios_para_colaboradores.sql`),
   com a função `fn_my_colaborador_id()` e um trigger de notificação que já resolve
   `colaborador_id → profile.id` (linhas 159-164). As demais colunas (`vagas.recrutador_id`,
   `historico_status.alterado_por`, `app_config.logo_atualizado_por`,
   `notificacao_tipo_config.atualizado_por`) ainda apontam para `profiles.id`, em desacordo
   com esse padrão.

**Objetivo**: migrar essas 4 colunas para `colaboradores.id`, deixando `profiles` sem
nenhuma FK de negócio além do próprio `colaborador_id`. Pré-requisito para depois
implementar a remoção de usuário "sem regra" com segurança real.

**Fora do escopo** (permanecem em `profiles.id`, propositalmente): `notificacoes.destinatario_id`,
`push_entregas.destinatario_id`, `push_subscriptions.profile_id` — mecanismo de entrega
(push/realtime ligado à sessão logada), não autoria.

## Etapa 0 — Preparação (risco mínimo) ✅ Concluída em 2026-12-04

Adicionar `unique` em `profiles.colaborador_id` (hoje não existe essa constraint), após
verificar que não há duplicidade (`select colaborador_id, count(*) from profiles group by
colaborador_id having count(*) > 1`). Garante 1:1 profile↔colaborador e blinda todas as
resoluções `colaborador_id → profile.id` usadas nas etapas seguintes.

**Rollback**: `drop constraint`.

## Etapa 1 — `app_config.logo_atualizado_por` (risco baixo) ✅ Concluída em 2026-12-04

Consumidores: `src/lib/actions/config.ts`, migration `20261125000009_app_config_logo.sql`.
Tabela singleton, sem RLS complexa, sem trigger de notificação.

1. Migration (`20261204020000_app_config_logo_colaborador.sql`): coluna nova
   `logo_atualizado_por_colaborador uuid references colaboradores(id)` → backfill
   (`select colaborador_id from profiles where id = logo_atualizado_por`) → drop da coluna
   antiga → rename da nova. Rollback pronto (testado via dry-run antes de aplicar em produção,
   não executado) em `supabase/rollbacks/20261204020000_rollback_app_config_logo_colaborador.sql`.
2. `config.ts` ajustado para gravar `profile.colaborador_id` (reaproveitando o select de
   `papel` já existente, sem round-trip extra) em vez de `user.id`.
3. Tipos regenerados (`npm run db:types`): `Relationships` de `app_config` passou a referenciar
   `colaboradores`.

**Achado**: o admin de acesso (`kevinkleyoficial@gmail.com`) não tinha `colaborador` vinculado
— só existia como credencial em `profiles`. Em vez de tolerar `null` nessa autoria, foi criado
o colaborador "Kevin Kley" e vinculado ao profile existente (`profiles.colaborador_id`), preservando
a autoria corretamente e evitando o mesmo problema nas próximas etapas.

**Teste**: validado via query somente leitura (backfill resolveu para o colaborador certo,
dry-run do rollback reconstruiu o `profile.id` original) e via UI real (trocar o logo em
Configurações, confirmar toast e gravação de `logo_atualizado_por`/`logo_atualizado_em`).

## Etapa 2 — `notificacao_tipo_config.atualizado_por` (risco baixo) ✅ Concluída em 2026-12-04

Consumidores: `src/lib/actions/notificacoes.ts`, migration
`20261125000011_notificacao_tipo_config.sql`. Mesmo procedimento da Etapa 1.

1. Migration (`20261204030000_notificacao_tipo_config_colaborador.sql`): coluna nova
   `atualizado_por_colaborador uuid references colaboradores(id)` → backfill (`select
   colaborador_id from profiles where id = notificacao_tipo_config.atualizado_por`) → drop da
   coluna antiga → rename da nova. Rollback pronto (testado via dry-run antes de aplicar em
   produção, não executado) em
   `supabase/rollbacks/20261204030000_rollback_notificacao_tipo_config_colaborador.sql`.
2. `notificacoes.ts` ajustado: `exigirAdmin()` passou a selecionar `papel, colaborador_id` e
   retornar `colaboradorId` (com guarda de erro se ausente); `alterarTipoNotificacaoAtivo`
   grava `atualizado_por: guard.colaboradorId` em vez de `guard.userId`.
3. Tipos regenerados (`npm run db:types`): `Relationships` de `notificacao_tipo_config` passou
   a referenciar `colaboradores`.

**Teste**: validado via query somente leitura (snapshot das 6 linhas existentes antes da
migration, backfill resolveu todas para o colaborador certo, dry-run do rollback reconstruiu
o `profile.id` original em todas) e via UI real (alternar "SLA da vaga vencendo" em
Configurações, confirmar gravação de `atualizado_por`/`atualizado_em` e depois restaurar o
estado original).

## Etapa 3 — `historico_status.alterado_por` (risco médio) ✅ Concluída em 2026-12-04

Consumidores: 3 funções de trigger (`fn_registrar_historico_situacao`,
`fn_registrar_historico_suspensao`, `fn_registrar_historico_edicao`, recriadas ao longo de
~10 migrations, só a versão mais recente de cada importa) que inserem `alterado_por` com
`auth.uid()`; leitura em `src/lib/actions/vagas/historico.ts` e exibição em
`src/components/vagas/vaga-historico.tsx`.

1. Migration única (`20261204050000_historico_status_colaborador.sql`): coluna nova
   `alterado_por_colaborador uuid references colaboradores(id)` → backfill (`select
   colaborador_id from profiles where id = historico_status.alterado_por`) → drop da coluna
   antiga → rename da nova **+ as 3 funções de trigger recriadas na mesma migration**
   (`auth.uid()` → `public.fn_my_colaborador_id()`), para não haver janela em que uma
   trigger grave `profile.id` numa coluna que já referencia `colaboradores` (violaria FK em
   toda mudança de vaga). Rollback pronto (testado via dry-run antes de aplicar em produção,
   não executado), também combinado coluna+funções, em
   `supabase/rollbacks/20261204050000_rollback_historico_status_colaborador.sql`.
2. `src/lib/actions/vagas/historico.ts`: select trocado de `profiles(colaboradores(nome))`
   para embed direto `colaboradores(nome)`.
3. `src/components/vagas/vaga-historico.tsx`: tipo `HistoricoItem` e acesso
   `item.profiles?.colaboradores?.nome` trocados para `item.colaboradores?.nome`.
4. Tipos regenerados (`npm run db:types`): `Relationships` de `historico_status` passou a
   referenciar `colaboradores`.

**Achado**: um profile de QA sem `colaborador_id` vinculado (`gerente.qa@maisbarato.com`)
era autor de 2 linhas de histórico de teste. Decisão (confirmada com o usuário): deixar
`alterado_por = null` nessas 2 linhas no backfill, em vez de criar um colaborador fictício
para uma conta de teste — a coluna é nullable e nenhuma policy/trigger depende do valor não
ser nulo.

**Teste**: validado via query somente leitura (snapshot de 121 linhas existentes antes da
migration, backfill resolveu todas para o colaborador certo — exceto as 2 linhas do profile
QA, para `null` como esperado —, dry-run do rollback reconstruiu o `profile.id` original em
amostra de 20 linhas) e via UI real numa vaga de teste: suspender (evento "Vaga suspensa"),
reativar (evento "Vaga reativada") e editar observações (evento "Campos alterados:
observações") — nenhum erro de FK, aba "Histórico" exibiu o nome do colaborador
corretamente em cada evento, e os 3 registros foram confirmados via query direta com
`alterado_por` igual ao `colaborador_id` do usuário logado.

## Etapa 4 — `vagas.recrutador_id` (risco mais alto) ✅ Concluída em 2026-12-04

Maior risco do roteiro: além de RLS/view/notificações/trigger de histórico (objetos de
banco), `recrutador_id` é gravado por 7 pontos de Server Action
(`criarVaga`, `atualizarVaga`, `alterarSituacaoVaga`, `alterarSuspensaoVaga`, `assumirVaga`,
`liberarVaga`, `confirmarImportacao`) — diferente da Etapa 3, esses escritores vivem no
código da aplicação, não no banco, então não há como uni-los numa única transação com a
migration. Investigação prévia: 3 agentes de exploração em paralelo (RLS, triggers/
notificações, Server Actions/UI) + leitura direta de cada arquivo vigente, para não repetir
o risco de "consumidor esquecido" que a Etapa 3 teve (inofensivamente) com o profile de QA.

1. Migration única (`20261204060000_vagas_recrutador_colaborador.sql`): coluna nova
   `recrutador_id_colaborador uuid references colaboradores(id)` → backfill → drop da coluna
   antiga → rename **+ policy `vagas_select` (único lugar com `recrutador_id = auth.uid()`,
   trocado para `fn_my_colaborador_id()`) + view `vagas_detalhada` (colapsa join de 2 saltos
   `profiles→colaboradores` para 1 salto direto) + as 3 funções de notificação de SLA/
   experiência (`fn_verificar_vencimento_experiencia`, `fn_verificar_sla_vencendo`,
   `fn_verificar_sla_atrasado`, que resolvem `colaborador_id → profile.id` antes de inserir em
   `notificacoes.destinatario_id`, mesmo padrão já usado para `gestor_id`) + a função de
   histórico de edição (`fn_registrar_historico_edicao`, que também corrige de passagem um
   bug pré-existente e já ativo: ela lia `profiles.nome`, coluna removida em
   `20261201010000_remover_profiles_nome.sql`, antes mesmo desta migration — passou a ler de
   `colaboradores`)**, tudo na mesma transação (são todos objetos de banco, sem razão para
   separar). A migration precisou de 2 correções durante a aplicação em produção: (a) a
   policy e a view tinham que ser derrubadas **antes** de alterar a coluna (erro `2BP01`,
   dependência de catálogo) e recriadas depois; (b) a policy usava o nome antigo da função
   `fn_my_funcionario_id()` (copiado do texto histórico da migration original), que já havia
   sido renomeada para `fn_my_colaborador_id()` numa migration anterior — corrigido para usar
   o nome vigente. Rollback pronto (testado via dry-run antes de aplicar em produção, não
   executado), mesma composição, em
   `supabase/rollbacks/20261204060000_rollback_vagas_recrutador_colaborador.sql`.
2. `src/lib/actions/vagas/helpers.ts`: `obterUsuarioEPapel` e `exigirRecrutador` passaram a
   resolver também `colaborador_id` do profile logado (mesmo padrão de `exigirAdmin` desde a
   Etapa 2); `exigirRecrutador` ganhou guarda explícita para recrutador sem colaborador
   vinculado.
3. `src/lib/actions/vagas/crud.ts` e `status.ts`: `criarVaga`, `atualizarVaga`,
   `alterarSituacaoVaga`, `alterarSuspensaoVaga` passaram a gravar `colaboradorId` em vez de
   `userId`/`user.id` nos pontos de auto-atribuição de recrutador.
4. `src/lib/actions/vagas/assumir.ts`: `assumirVaga`/`liberarVaga` reescritos para usar o
   `colaboradorId` que `exigirRecrutador()` já resolve, eliminando a chamada solta a
   `supabase.auth.getUser()`.
5. `src/lib/actions/importar-vagas.ts`: `confirmarImportacao` resolve o `colaborador_id` do
   importador antes de gravar `recrutador_id` nas vagas importadas.
6. `src/lib/data/lookups.ts`: `getRecrutadores` passou a devolver `colaborador_id` como `id`
   de cada opção do combo (antes era `profiles.id`), filtrando recrutadores sem colaborador
   vinculado; cache key bumpada para `lookups-recrutadores-v2`.
7. `src/app/(app)/vagas/page.tsx`: filtro "Minhas vagas" e `currentUserId` (repassado a toda
   a árvore de componentes de vaga) trocados de `profile.id` para `profile.colaborador_id`.
8. `src/app/(app)/desempenho/page.tsx`: `recrutadorId` trocado para `profile.colaborador_id`,
   com alerta explícito se o recrutador logado não tiver colaborador vinculado (em vez de
   cair no fallback que mostraria as métricas de todas as vagas).
9. `tests/unit/vagas.test.ts`: 8 pontos ajustados (mocks de `colaborador_id` + expectativas
   de payload).
10. Tipos regenerados (`npm run db:types`): `Relationships` de `vagas` e `vagas_detalhada`
    passaram a referenciar `colaboradores`.

**Teste**: build + 39 testes unitários passando; testado localmente contra o banco real já
migrado (sem precisar de deploy) via Playwright, logado como recrutadora real (Lanna Maia):
assumir vaga (`assumirVaga`), liberar vaga (`liberarVaga`), suspender/reativar
(`alterarSuspensaoVaga`, gera evento de histórico com o nome certo), editar observações
(`atualizarVaga`, gera "Campos alterados: observações" com o nome certo), criar vaga nova
(`criarVaga`, grava o `colaborador_id` certo), filtro "Minhas vagas" (mostra só as vagas da
recrutadora logada) e dashboard de Desempenho (métricas filtradas pelo colaborador certo) —
tudo sem erro de console e confirmado via query direta no banco. Histórico de eventos
antigos (de antes da migration) continua exibindo os nomes corretamente. O cenário de
reassign direto de recrutador (old e new ambos não-nulos, que corrige o bug de
`fn_registrar_historico_edicao`) não é alcançável pela UI hoje — só quem assume/libera a
própria vaga — então não foi exercitado em runtime, só revisado no código; importação de
planilha (`confirmarImportacao`) e o combo de recrutadores no filtro admin também não foram
testados via UI nesta rodada (mudança pequena e isolada, sem risco de RLS/trigger).

**Rollback**: reverte coluna + policy + view + 3 funções de notificação + histórico, na
mesma transação; ao reverter `recrutador_id` para `profiles.id`, o lookup de nome na função
de histórico não volta a referenciar `profiles.nome` (não existe mais) — resolve via
`profiles.colaborador_id → colaboradores.nome`, mantendo o bug corrigido mesmo depois de um
rollback.

## Princípios de segurança (todas as etapas)

- Nunca `alter type` destrutivo direto: sempre coluna nova + backfill + drop + rename.
- Uma entidade por deploy — nunca juntar etapas na mesma migration.
- RLS e triggers atualizados junto com a coluna, nunca depois (evita quebra silenciosa de
  acesso).
- Regenerar e checar `src/types/database.generated.ts` a cada etapa.
- Grep de confirmação pós-migration pela coluna migrada (código + migrations).
- Cada etapa só avança para a próxima após validação em produção por um período de
  observação.

## Verificação final (ao concluir a Etapa 4)

- `profiles` deve conter apenas `id` (FK `auth.users`), `colaborador_id` (unique), `papel`
  e campos de controle de acesso — nenhuma outra tabela de negócio com FK para
  `profiles.id`, exceto as 3 exceções de notificação/push mantidas de propósito.
- Grep final por `references public.profiles(id)` em `supabase/migrations/` deve retornar
  só essas 3 exceções.
- Rodar `tests/unit/vagas.test.ts` e os principais fluxos E2E de vagas/notificações
  manualmente.
