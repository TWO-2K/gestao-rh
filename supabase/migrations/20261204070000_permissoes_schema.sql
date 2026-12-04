-- Etapa A1 do plano de migração de permissões (docs/plano-migracao-permissoes.md): cria o
-- schema novo de permissões granulares, puramente aditivo. Não altera nem lê profiles.papel,
-- não cria policy nova, não é referenciada por nenhum código ainda — zero risco de regressão.
--
-- Rollback em supabase/rollbacks/20261204070000_rollback_permissoes_schema.sql.

-- Catálogo fixo de permissões existentes no sistema (seed via migration, não via UI).
create table public.permissoes (
  id text primary key,       -- ex: 'rh.vagas.criar', 'rh.vagas.aprovar_gerente', 'rh.admin'
  modulo text not null,      -- ex: 'rh', 'dp', 'financeiro' — só agrupamento/exibição
  descricao text not null
);

-- Vínculo N:N entre profile e permissão.
create table public.profile_permissoes (
  profile_id uuid not null references public.profiles(id) on delete cascade,
  permissao_id text not null references public.permissoes(id),
  primary key (profile_id, permissao_id)
);

-- Marca o superusuário real do sistema — bypassa qualquer checagem de permissão, inclusive em
-- módulos futuros, sem precisar de seed/backfill por módulo novo. Independente de papel.
alter table public.profiles
  add column is_superadmin boolean not null default false;

-- Seed do catálogo inicial (mapeamento de papel -> permissão da Etapa A1 do plano).
insert into public.permissoes (id, modulo, descricao) values
  ('rh.admin', 'rh', 'Administração geral do módulo de RH'),
  ('rh.usuarios.gerenciar', 'rh', 'Gerenciar usuários do sistema'),
  ('rh.vagas.recrutar', 'rh', 'Atuar como recrutador em vagas'),
  ('rh.cadastros.editar', 'rh', 'Editar cadastros (cargos, setores, unidades etc.)'),
  ('rh.vagas.aprovar_rh', 'rh', 'Aprovar vaga na etapa de RH'),
  ('rh.vagas.aprovar_gerente', 'rh', 'Aprovar vaga na etapa de gerente'),
  ('rh.vagas.solicitar', 'rh', 'Solicitar abertura de vaga');
