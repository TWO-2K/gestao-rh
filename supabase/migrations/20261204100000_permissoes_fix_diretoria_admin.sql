-- Correção nº2 da Etapa A2 (docs/plano-migracao-permissoes.md). A A2 deu rh.admin para
-- diretoria, mas a equivalência "admin = diretoria" no código real existe só em um lugar:
-- vagas/helpers.ts#exigirAdmin (usado apenas na aprovação de vaga). Todas as outras checagens
-- de admin (usuarios.ts, notificacoes.ts, config.ts, configuracoes/page.tsx, usuarios/page.tsx)
-- liberam só admin, nunca diretoria. rh.admin ficava impreciso (sugeria poder geral de admin).
-- Troca diretoria de rh.admin para uma permissão específica da etapa de aprovação, no mesmo
-- padrão de rh.vagas.aprovar_rh / rh.vagas.aprovar_gerente.
--
-- Rollback em supabase/rollbacks/20261204100000_rollback_permissoes_fix_diretoria_admin.sql.

insert into public.permissoes (id, modulo, descricao) values
  ('rh.vagas.aprovar_diretoria', 'rh', 'Aprovar vaga na etapa de diretoria')
on conflict (id) do nothing;

insert into public.profile_permissoes (profile_id, permissao_id)
select id, 'rh.vagas.aprovar_diretoria' from public.profiles where papel = 'diretoria'
on conflict (profile_id, permissao_id) do nothing;

delete from public.profile_permissoes pp
using public.profiles p
where pp.profile_id = p.id
  and p.papel = 'diretoria'
  and pp.permissao_id = 'rh.admin';
