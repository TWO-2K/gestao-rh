-- Continuação de 20261201080000: agora que 'coordenador_rh' e 'aguardando_rh'
-- já existem como rótulos de enum, cria a função de papel, a policy de
-- update, o trigger guard, e atualiza select/recrutador/view para o novo
-- estado — mesmo padrão já usado para gerente/diretoria.

create or replace function public.fn_is_coordenador_rh()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles where id = auth.uid() and papel = 'coordenador_rh'
  );
$$;

-- RH precisa ver/agir sobre vagas de todas as unidades, igual admin/recrutador.
create or replace function public.fn_has_unidade_access(p_unidade_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.fn_is_admin()
    or public.fn_is_recrutador()
    or public.fn_is_coordenador_rh()
    or exists (
      select 1 from public.profile_unidades pu
      where pu.profile_id = auth.uid() and pu.unidade_id = p_unidade_id
    );
$$;

drop policy if exists "vagas_select" on public.vagas;
create policy "vagas_select" on public.vagas for select to authenticated
  using (
    (
      public.fn_has_unidade_access(unidade_id)
      and (
        public.fn_is_admin()
        or public.fn_is_recrutador()
        or public.fn_is_coordenador_rh()
        or (situacao not in ('aguardando_diretoria', 'pendente_gerente', 'aguardando_rh'))
        or gestor_id = public.fn_my_funcionario_id()
        or public.fn_is_gerente_da_unidade(unidade_id)
      )
    )
    or recrutador_id = auth.uid()
  );

drop policy if exists "vagas_update_recrutador" on public.vagas;
create policy "vagas_update_recrutador" on public.vagas for update to authenticated
  using (
    public.fn_is_recrutador()
    and public.fn_has_unidade_access(unidade_id)
    and situacao <> 'aguardando_diretoria'
    and situacao <> 'aguardando_rh'
  )
  with check (
    public.fn_is_recrutador()
    and public.fn_has_unidade_access(unidade_id)
    and situacao <> 'aguardando_diretoria'
    and situacao <> 'aguardando_rh'
  );

drop policy if exists "vagas_update_rh" on public.vagas;
create policy "vagas_update_rh" on public.vagas for update to authenticated
  using (
    public.fn_is_coordenador_rh()
    and situacao = 'aguardando_rh'
  )
  with check (
    public.fn_is_coordenador_rh()
    and situacao in ('em_aberto', 'rejeitado')
  );

create or replace function public.fn_guard_vagas_update_rh()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  acting_papel public.papel_usuario;
begin
  select papel into acting_papel from public.profiles where id = auth.uid();

  if acting_papel = 'coordenador_rh' then
    if old.situacao is distinct from new.situacao
      and (old.situacao <> 'aguardando_rh' or new.situacao not in ('em_aberto', 'rejeitado'))
    then
      raise exception 'RH só pode aprovar (em_aberto) ou rejeitar (rejeitado) uma vaga aguardando RH';
    end if;

    if new.numero_senior is distinct from old.numero_senior
      or new.unidade_id is distinct from old.unidade_id
      or new.cargo_id is distinct from old.cargo_id
      or new.setor_id is distinct from old.setor_id
      or new.horario_trabalho_id is distinct from old.horario_trabalho_id
      or new.gestor_id is distinct from old.gestor_id
      or new.motivo is distinct from old.motivo
      or new.colaborador_substituido is distinct from old.colaborador_substituido
      or new.justificativa is distinct from old.justificativa
      or new.data_abertura is distinct from old.data_abertura
      or new.sla_dias is distinct from old.sla_dias
      or new.candidato_aprovado is distinct from old.candidato_aprovado
      or new.data_fechamento is distinct from old.data_fechamento
      or new.data_admissao is distinct from old.data_admissao
      or new.recrutador_id is distinct from old.recrutador_id
      or new.suspensa is distinct from old.suspensa
      or new.motivo_suspensao is distinct from old.motivo_suspensao
      or new.observacoes is distinct from old.observacoes
    then
      raise exception 'RH não pode alterar dados da vaga, apenas aprovar ou rejeitar';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_vagas_update_rh on public.vagas;
create trigger trg_guard_vagas_update_rh
  before update on public.vagas
  for each row
  execute function public.fn_guard_vagas_update_rh();

-- View vagas_detalhada: tempo aguardando RH também não conta contra o SLA do
-- recrutamento, mesmo raciocínio já aplicado a pendente_gerente/aguardando_diretoria.
drop view public.vagas_detalhada;

create view public.vagas_detalhada
with (security_invoker = true)
as
select
  v.*,
  case
    when v.situacao in ('cancelado', 'pendente_gerente', 'aguardando_diretoria', 'aguardando_rh') then null
    else (coalesce(v.data_fechamento, current_date) - v.data_abertura)
  end as dias_em_aberto,
  case
    when v.suspensa and v.situacao = 'em_aberto' then 'suspenso'
    when v.situacao in ('cancelado', 'pendente_gerente', 'aguardando_diretoria', 'aguardando_rh') then null
    when (coalesce(v.data_fechamento, current_date) - v.data_abertura) > v.sla_dias then 'em_atraso'
    else 'no_prazo'
  end as status_sla,
  u.nome as unidade_nome,
  c.nome as cargo_nome,
  s.nome as setor_nome,
  h.nome as horario_trabalho_nome,
  pf.nome as recrutador_nome,
  g.nome as gestor_nome
from public.vagas v
join public.unidades u on u.id = v.unidade_id
join public.cargos c on c.id = v.cargo_id
join public.setores s on s.id = v.setor_id
left join public.horarios_trabalho h on h.id = v.horario_trabalho_id
left join public.profiles p on p.id = v.recrutador_id
left join public.funcionarios pf on pf.id = p.funcionario_id
left join public.funcionarios g on g.id = v.gestor_id;

grant select on public.vagas_detalhada to authenticated;
