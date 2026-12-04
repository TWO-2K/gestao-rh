-- Etapa 2 do plano de padronização de autoria em colaboradores
-- (docs/plano-migracao-colaboradores.md): migra notificacao_tipo_config.atualizado_por
-- de profiles.id para colaboradores.id.
--
-- Padrão: coluna nova + backfill + drop da antiga + rename. Rollback em
-- supabase/rollbacks/20261204030000_rollback_notificacao_tipo_config_colaborador.sql.
alter table public.notificacao_tipo_config
  add column atualizado_por_colaborador uuid references public.colaboradores(id);

update public.notificacao_tipo_config
set atualizado_por_colaborador = (
  select colaborador_id from public.profiles where id = notificacao_tipo_config.atualizado_por
)
where atualizado_por is not null;

alter table public.notificacao_tipo_config drop column atualizado_por;

alter table public.notificacao_tipo_config
  rename column atualizado_por_colaborador to atualizado_por;
