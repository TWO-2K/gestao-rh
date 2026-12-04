-- Rollback da Etapa A1 (docs/plano-migracao-permissoes.md). Só pode ser aplicada antes de
-- qualquer etapa que passe a depender de permissoes/profile_permissoes/is_superadmin (A2 em
-- diante). Não altera profiles.papel nem dados de autorização em uso.

delete from public.profile_permissoes;
drop table public.profile_permissoes;
drop table public.permissoes;

alter table public.profiles
  drop column is_superadmin;
