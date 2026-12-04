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

## Etapa 4 — `vagas.recrutador_id` (risco mais alto)

Usado em:
- **RLS**: `vagas_select` (`20261201090000_coordenador_rh_gate_rls.sql`,
  `recrutador_id = auth.uid()`) e outras policies em `20261126000018`, `20261130170000`,
  `20261201040000`, `20261129172000`, `20261201110000`, `20261201100000`, `20261201050000`.
- **Triggers de notificação**: `20261125000005`, `20261125000007`, `20261125000008` (usam
  `v.recrutador_id` direto como `p_destinatario_id`, que precisa ser `profiles.id`).
- **View** `vagas_detalhada` (`20261203020000`) — já faz join `profiles → colaboradores`,
  exibição de nome não muda.
- **Server Actions**: `src/lib/actions/vagas/crud.ts`, `status.ts`, `assumir.ts`,
  `src/lib/actions/importar-vagas.ts`.
- **UI**: `vaga-sheet.tsx`, `vagas-kanban.tsx`, `vagas-filtros.tsx`,
  `dashboard-recrutador-filtros.tsx`, `src/lib/data/vagas.ts`,
  `src/lib/data/dashboard-recrutador.ts`.

Passos:

1. **Migration de coluna**: `recrutador_id_colaborador uuid references colaboradores(id)` →
   backfill → drop/rename.
2. **RLS**: trocar `recrutador_id = auth.uid()` por `recrutador_id = public.fn_my_colaborador_id()`
   em cada policy listada — mesmo padrão já aplicado em `vagas_select_gestor` /
   `vagas_insert_gestor` (`20261124000001_portal_gestor_rls.sql`).
3. **Triggers de notificação**: replicar o padrão já existente nas linhas 159-164 de
   `20261202010000_rename_funcionarios_para_colaboradores.sql` (resolve `gestor_id → profile.id`
   hoje):
   ```sql
   insert into public.notificacoes (destinatario_id, tipo, titulo, mensagem, vaga_id)
   select p.id, v_tipo, v_titulo, v_mensagem, v.id
   from public.profiles p
   where p.colaborador_id = v.recrutador_id;
   ```
   em vez de `perform public.fn_criar_notificacao(v.recrutador_id, ...)` direto, nas 3
   migrations de trigger (recriando as funções via `create or replace`).
4. **Server Actions**: resolver `colaborador_id` antes de gravar/comparar `recrutador_id`
   (via `fn_my_colaborador_id()` ou o `colaborador_id` do profile atual).
5. **UI**: ajustar combos de seleção de recrutador para listar colaboradores (com papel
   recrutador no profile vinculado) em vez de profiles diretamente.
6. **Regenerar tipos**.

**Teste** (mais extenso, obrigatório antes de concluir):
- Login como recrutador: vagas visíveis/editáveis continuam corretas (RLS).
- Criar/importar vaga atribuindo recrutador: gravação correta.
- Assumir vaga (`assumir.ts`): `recrutador_id` grava o colaborador certo.
- Notificações (vencimento de experiência, SLA vencendo, SLA atrasado): chegam ao profile
  certo do recrutador certo.
- Dashboard de desempenho e filtros por recrutador: dados corretos.
- Reassign de recrutador numa vaga existente: atualização e histórico corretos.

**Rollback**: reverter a migration inteira da etapa (policies + triggers + coluna) de uma
vez, já que são interdependentes; o backfill torna a coluna antiga reconstituível.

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
