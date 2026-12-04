-- Rollback da Etapa A2 (docs/plano-migracao-permissoes.md). Remove apenas os vínculos
-- inseridos pelo backfill e reverte is_superadmin nos profiles que ele marcou, sem apagar o
-- catálogo de permissões nem as tabelas/coluna criadas na Etapa A1.

delete from public.profile_permissoes pp
using public.profiles p
where pp.profile_id = p.id
  and (
    (p.papel = 'diretoria' and pp.permissao_id in ('rh.admin', 'rh.usuarios.gerenciar'))
    or (p.papel = 'recrutador' and pp.permissao_id in ('rh.vagas.recrutar', 'rh.cadastros.editar'))
    or (p.papel = 'coordenador_rh' and pp.permissao_id = 'rh.vagas.aprovar_rh')
    or (p.papel = 'gerente' and pp.permissao_id = 'rh.vagas.aprovar_gerente')
    or (p.papel = 'gestor' and pp.permissao_id = 'rh.vagas.solicitar')
  );

update public.profiles
set is_superadmin = false
where papel = 'admin';
