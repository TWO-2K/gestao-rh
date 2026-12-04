-- Rollback da migration 20261204020000_app_config_logo_colaborador.sql.
-- Aplicar manualmente só se a Etapa 1 apresentar problema em produção.
-- Reconstrói logo_atualizado_por apontando de volta para profiles.id,
-- resolvendo colaborador_id -> profile.id (1:1 garantido pela constraint
-- profiles_colaborador_id_key da Etapa 0).
--
-- Este arquivo fica fora de supabase/migrations/ de propósito: não deve ser
-- aplicado automaticamente por `supabase migration list`/`db:push`.
alter table public.app_config
  add column logo_atualizado_por_profile uuid references public.profiles(id);

update public.app_config
set logo_atualizado_por_profile = (
  select id from public.profiles where colaborador_id = app_config.logo_atualizado_por
)
where logo_atualizado_por is not null;

alter table public.app_config drop column logo_atualizado_por;

alter table public.app_config
  rename column logo_atualizado_por_profile to logo_atualizado_por;
