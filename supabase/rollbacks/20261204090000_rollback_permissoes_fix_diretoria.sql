-- Rollback da correção 20261204090000. Repõe rh.usuarios.gerenciar para profiles diretoria,
-- voltando ao estado (incorreto) da Etapa A2 original.

insert into public.profile_permissoes (profile_id, permissao_id)
select id, 'rh.usuarios.gerenciar' from public.profiles where papel = 'diretoria'
on conflict (profile_id, permissao_id) do nothing;
