-- fn_guard_vagas_update_diretoria e fn_guard_vagas_update_rh bloqueavam
-- qualquer alteração em observacoes, mas rejeitarVaga/rejeitarVagaRH
-- legitimamente anexam o motivo da rejeição em observacoes na mesma
-- atualização que muda situacao para 'rejeitado'. Isso fazia a rejeição
-- cair no "não pode alterar dados da vaga" enquanto a aprovação (que só
-- toca situacao) funcionava normalmente.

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
      and (old.situacao <> 'aguardando_diretoria' or new.situacao not in ('aguardando_rh', 'rejeitado'))
    then
      raise exception 'Diretoria só pode aprovar (aguardando_rh) ou rejeitar (rejeitado) uma vaga aguardando diretoria';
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
      or (new.observacoes is distinct from old.observacoes and new.situacao <> 'rejeitado')
    then
      raise exception 'Diretoria não pode alterar dados da vaga, apenas aprovar ou rejeitar';
    end if;
  end if;

  return new;
end;
$$;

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
      or (new.observacoes is distinct from old.observacoes and new.situacao <> 'rejeitado')
    then
      raise exception 'RH não pode alterar dados da vaga, apenas aprovar ou rejeitar';
    end if;
  end if;

  return new;
end;
$$;
