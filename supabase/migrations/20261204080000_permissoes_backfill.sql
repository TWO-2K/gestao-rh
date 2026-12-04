-- Etapa A2 do plano de migração de permissões (docs/plano-migracao-permissoes.md): backfill dos
-- dados de permissões/superadmin a partir do papel atual de cada profile. Puramente aditivo —
-- nenhum código do app lê profile_permissoes/is_superadmin ainda, então não altera nenhum
-- comportamento em produção.
--
-- Rollback em supabase/rollbacks/20261204080000_rollback_permissoes_backfill.sql.

-- admin -> superusuário real, sem linha em profile_permissoes.
update public.profiles
set is_superadmin = true
where papel = 'admin';

-- demais papéis -> permissões equivalentes, via profile_permissoes.
insert into public.profile_permissoes (profile_id, permissao_id)
select id, 'rh.admin' from public.profiles where papel = 'diretoria'
union all
select id, 'rh.usuarios.gerenciar' from public.profiles where papel = 'diretoria'
union all
select id, 'rh.vagas.recrutar' from public.profiles where papel = 'recrutador'
union all
select id, 'rh.cadastros.editar' from public.profiles where papel = 'recrutador'
union all
select id, 'rh.vagas.aprovar_rh' from public.profiles where papel = 'coordenador_rh'
union all
select id, 'rh.vagas.aprovar_gerente' from public.profiles where papel = 'gerente'
union all
select id, 'rh.vagas.solicitar' from public.profiles where papel = 'gestor'
on conflict (profile_id, permissao_id) do nothing;
