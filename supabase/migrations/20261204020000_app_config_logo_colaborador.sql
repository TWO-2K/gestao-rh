-- Etapa 1 do plano de padronização de autoria em colaboradores
-- (docs/plano-migracao-colaboradores.md): migra app_config.logo_atualizado_por
-- de profiles.id para colaboradores.id, pra sobreviver à remoção futura de um
-- usuário/login sem perder o registro de quem atualizou o logo.
--
-- Padrão: coluna nova + backfill + drop da antiga + rename (nunca alter
-- destrutivo direto). Rollback pronto em
-- supabase/rollbacks/20261204020000_rollback_app_config_logo_colaborador.sql.
alter table public.app_config
  add column logo_atualizado_por_colaborador uuid references public.colaboradores(id);

update public.app_config
set logo_atualizado_por_colaborador = (
  select colaborador_id from public.profiles where id = app_config.logo_atualizado_por
)
where logo_atualizado_por is not null;

alter table public.app_config drop column logo_atualizado_por;

alter table public.app_config
  rename column logo_atualizado_por_colaborador to logo_atualizado_por;
