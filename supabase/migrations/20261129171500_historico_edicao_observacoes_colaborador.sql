-- fn_guard_vagas_update_diretoria() (20261128000001) também nunca incluiu
-- colaborador_substituido/observacoes entre os campos protegidos contra
-- edição por diretoria, permitindo que diretoria alterasse esses dois campos
-- mesmo fora do fluxo de aprovação/rejeição.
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
      and (old.situacao <> 'pendente_aprovacao' or new.situacao not in ('em_aberto', 'rejeitado'))
    then
      raise exception 'Diretoria só pode aprovar (em_aberto) ou rejeitar (rejeitado) uma vaga pendente de aprovação';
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

-- fn_registrar_historico_edicao() (20261128000001) nunca incluiu observacoes
-- nem colaborador_substituido na lista de campos rastreados, então editar só
-- esses campos não gerava nenhuma linha em historico_status, para nenhum
-- usuário (não era um problema de ownership/RLS).
create or replace function public.fn_registrar_historico_edicao()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_campos text[] := array[]::text[];
begin
  if (old.situacao is distinct from new.situacao) or (old.suspensa is distinct from new.suspensa) then
    return new;
  end if;

  if old.numero_senior is distinct from new.numero_senior then v_campos := v_campos || 'nº Senior'::text; end if;
  if old.unidade_id is distinct from new.unidade_id then v_campos := v_campos || 'unidade'::text; end if;
  if old.cargo_id is distinct from new.cargo_id then v_campos := v_campos || 'cargo'::text; end if;
  if old.setor_id is distinct from new.setor_id then v_campos := v_campos || 'setor'::text; end if;
  if old.horario_trabalho_id is distinct from new.horario_trabalho_id then v_campos := v_campos || 'horário de trabalho'::text; end if;
  if old.gestor_id is distinct from new.gestor_id then v_campos := v_campos || 'gestor solicitante'::text; end if;
  if old.motivo is distinct from new.motivo then v_campos := v_campos || 'motivo'::text; end if;
  if old.colaborador_substituido is distinct from new.colaborador_substituido then v_campos := v_campos || 'colaborador a ser substituído'::text; end if;
  if old.justificativa is distinct from new.justificativa then v_campos := v_campos || 'justificativa'::text; end if;
  if old.data_abertura is distinct from new.data_abertura then v_campos := v_campos || 'data de abertura'::text; end if;
  if old.sla_dias is distinct from new.sla_dias then v_campos := v_campos || 'SLA (dias)'::text; end if;
  if old.candidato_aprovado is distinct from new.candidato_aprovado then v_campos := v_campos || 'candidato(a) aprovado(a)'::text; end if;
  if old.data_fechamento is distinct from new.data_fechamento then v_campos := v_campos || 'data de fechamento'::text; end if;
  if old.data_admissao is distinct from new.data_admissao then v_campos := v_campos || 'data de admissão'::text; end if;
  if old.recrutador_id is distinct from new.recrutador_id then v_campos := v_campos || 'recrutador(a)'::text; end if;
  if old.observacoes is distinct from new.observacoes then v_campos := v_campos || 'observações'::text; end if;

  if array_length(v_campos, 1) is null then
    return new;
  end if;

  insert into public.historico_status
    (vaga_id, situacao_anterior, situacao_nova, alterado_por, tipo_evento, observacao)
  values (
    new.id,
    new.situacao,
    new.situacao,
    auth.uid(),
    'edicao',
    'Campos alterados: ' || array_to_string(v_campos, ', ')
  );

  return new;
end;
$$;
