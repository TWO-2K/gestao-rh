-- Etapa 0 do plano de padronização de autoria em colaboradores
-- (docs/plano-migracao-colaboradores.md): garante 1:1 entre profile e
-- colaborador, pré-requisito para as resoluções colaborador_id -> profile.id
-- usadas nas etapas seguintes (recrutador_id, alterado_por, etc).
--
-- A checagem abaixo aborta a migration (em vez de quebrar a constraint)
-- se algum colaborador já estiver vinculado a mais de um profile hoje.
do $$
begin
  if exists (
    select 1
    from public.profiles
    where colaborador_id is not null
    group by colaborador_id
    having count(*) > 1
  ) then
    raise exception 'Existem colaboradores vinculados a mais de um profile; resolver antes de aplicar a constraint unique em profiles.colaborador_id.';
  end if;
end $$;

alter table public.profiles
  add constraint profiles_colaborador_id_key unique (colaborador_id);
