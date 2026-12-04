-- Rollback da migration 20261204030000_notificacao_tipo_config_colaborador.sql.
-- Aplicar manualmente só se a Etapa 2 apresentar problema em produção.
alter table public.notificacao_tipo_config
  add column atualizado_por_profile uuid references public.profiles(id);

update public.notificacao_tipo_config
set atualizado_por_profile = (
  select id from public.profiles where colaborador_id = notificacao_tipo_config.atualizado_por
)
where atualizado_por is not null;

alter table public.notificacao_tipo_config drop column atualizado_por;

alter table public.notificacao_tipo_config
  rename column atualizado_por_profile to atualizado_por;
