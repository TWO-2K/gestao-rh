-- A migration anterior (20261201060000) renomeou o rótulo do enum
-- 'pendente_aprovacao' -> 'aguardando_diretoria'. Isso é seguro para dados já
-- gravados, mas views/policies/funções que contêm o literal 'pendente_aprovacao'
-- escrito no corpo (comparações `situacao = 'pendente_aprovacao'` etc.) param
-- de funcionar, porque esse literal deixou de existir como rótulo válido do
-- enum ("invalid input value for enum situacao_vaga"). Precisam ser
-- recriadas apontando para o novo rótulo.

-- View vagas_detalhada (última versão: 20261201050000_sla_nulo_antes_de_em_aberto.sql)
drop view public.vagas_detalhada;

create view public.vagas_detalhada
with (security_invoker = true)
as
select
  v.*,
  case
    when v.situacao in ('cancelado', 'pendente_gerente', 'aguardando_diretoria') then null
    else (coalesce(v.data_fechamento, current_date) - v.data_abertura)
  end as dias_em_aberto,
  case
    when v.suspensa and v.situacao = 'em_aberto' then 'suspenso'
    when v.situacao in ('cancelado', 'pendente_gerente', 'aguardando_diretoria') then null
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

-- Policy vagas_select (última versão: 20261201040000_vagas_recrutador_ve_pendente_gerente.sql)
drop policy if exists "vagas_select" on public.vagas;
create policy "vagas_select" on public.vagas for select to authenticated
  using (
    (
      public.fn_has_unidade_access(unidade_id)
      and (
        public.fn_is_admin()
        or public.fn_is_recrutador()
        or (situacao <> 'aguardando_diretoria' and situacao <> 'pendente_gerente')
        or gestor_id = public.fn_my_funcionario_id()
        or public.fn_is_gerente_da_unidade(unidade_id)
      )
    )
    or recrutador_id = auth.uid()
  );

-- Policy vagas_update_recrutador (única versão: 20261124000011_vaga_pendente_aprovacao_rls.sql)
drop policy if exists "vagas_update_recrutador" on public.vagas;
create policy "vagas_update_recrutador" on public.vagas for update to authenticated
  using (
    public.fn_is_recrutador()
    and public.fn_has_unidade_access(unidade_id)
    and situacao <> 'aguardando_diretoria'
  )
  with check (
    public.fn_is_recrutador()
    and public.fn_has_unidade_access(unidade_id)
    and situacao <> 'aguardando_diretoria'
  );

-- Policy vagas_update_diretoria (última versão: 20261126000015_vaga_rejeitado_rls.sql)
drop policy if exists "vagas_update_diretoria" on public.vagas;
create policy "vagas_update_diretoria" on public.vagas for update to authenticated
  using (
    public.fn_is_admin()
    and not public.fn_is_super_admin()
    and situacao = 'aguardando_diretoria'
  )
  with check (
    public.fn_is_admin()
    and not public.fn_is_super_admin()
    and situacao in ('em_aberto', 'rejeitado')
  );

-- Função fn_guard_vagas_update_diretoria (última versão: 20261129171500_historico_edicao_observacoes_colaborador.sql)
create or replace function public.fn_guard_vagas_update_diretoria()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  acting_papel public.papel_usuario;
begin
  select papel into acting_papel from public.profiles where id = auth.uid();

  if acting_papel = 'diretoria' then
    if old.situacao is distinct from new.situacao
      and (old.situacao <> 'aguardando_diretoria' or new.situacao not in ('em_aberto', 'rejeitado'))
    then
      raise exception 'Diretoria só pode aprovar (em_aberto) ou rejeitar (rejeitado) uma vaga aguardando diretoria';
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
      raise exception 'Diretoria não pode alterar dados da vaga, apenas aprovar ou rejeitar';
    end if;
  end if;

  return new;
end;
$$;
