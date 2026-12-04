-- Rollback da correção 20261204100000. Repõe rh.admin para profiles diretoria e remove
-- rh.vagas.aprovar_diretoria (vínculo e catálogo), voltando ao estado da Etapa A2 original.

insert into public.profile_permissoes (profile_id, permissao_id)
select id, 'rh.admin' from public.profiles where papel = 'diretoria'
on conflict (profile_id, permissao_id) do nothing;

delete from public.profile_permissoes pp
using public.profiles p
where pp.profile_id = p.id
  and p.papel = 'diretoria'
  and pp.permissao_id = 'rh.vagas.aprovar_diretoria';

delete from public.permissoes where id = 'rh.vagas.aprovar_diretoria';
