-- Correção do mapeamento da Etapa A2 (docs/plano-migracao-permissoes.md). O código real hoje
-- tem dois escopos de "admin" distintos: vagas/helpers.ts#exigirAdmin libera admin + diretoria,
-- mas usuarios.ts#exigirAdmin libera só admin (diretoria não cria/edita usuário). A A2 deu
-- rh.usuarios.gerenciar também para diretoria, o que seria uma regressão de permissão quando a
-- Etapa B2 trocar essas checagens. Remove apenas esse vínculo indevido; diretoria permanece com
-- rh.admin.
--
-- Rollback em supabase/rollbacks/20261204090000_rollback_permissoes_fix_diretoria.sql.

delete from public.profile_permissoes pp
using public.profiles p
where pp.profile_id = p.id
  and p.papel = 'diretoria'
  and pp.permissao_id = 'rh.usuarios.gerenciar';
