-- atualizarStatusExperiencia (src/lib/actions/vagas.ts) grava o resultado do
-- período de experiência (aprovado/reprovado), mas isso não aparecia no
-- histórico da vaga: fn_registrar_historico_edicao só olhava "Campos
-- alterados" genérico e nem experiencia_1_status/experiencia_2_status entravam
-- nessa lista. Adiciona uma mensagem explícita pra cada período.
create or replace function public.fn_registrar_historico_edicao()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_campos text[] := array[]::text[];
  v_msg_recrutador text;
  v_nome_antigo text;
  v_nome_novo text;
  v_partes text[] := array[]::text[];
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
  if old.observacoes is distinct from new.observacoes then v_campos := v_campos || 'observações'::text; end if;

  if old.recrutador_id is distinct from new.recrutador_id then
    if old.recrutador_id is null then
      -- quem assume só pode assumir pra si mesmo (assumirVaga), então o nome
      -- já aparece em "alterado_por" logo abaixo no histórico; repetir aqui é redundante.
      v_msg_recrutador := 'Vaga assumida';
    elsif new.recrutador_id is null then
      -- mesma lógica: só quem está com a vaga pode liberá-la (liberarVaga).
      v_msg_recrutador := 'Vaga liberada';
    else
      select nome into v_nome_antigo from public.profiles where id = old.recrutador_id;
      select nome into v_nome_novo from public.profiles where id = new.recrutador_id;
      v_msg_recrutador := 'Recrutador(a) alterado(a) de ' || coalesce(v_nome_antigo, 'desconhecido') || ' para ' || coalesce(v_nome_novo, 'desconhecido');
    end if;
    v_partes := v_partes || v_msg_recrutador;
  end if;

  if old.experiencia_1_status is distinct from new.experiencia_1_status then
    v_partes := v_partes || ('Experiência 1: ' || case new.experiencia_1_status
      when 'aprovado' then 'aprovada'
      when 'reprovado' then 'reprovada'
      else 'pendente'
    end);
  end if;

  if old.experiencia_2_status is distinct from new.experiencia_2_status then
    v_partes := v_partes || ('Experiência 2: ' || case new.experiencia_2_status
      when 'aprovado' then 'aprovada'
      when 'reprovado' then 'reprovada'
      else 'pendente'
    end);
  end if;

  if array_length(v_campos, 1) is not null then
    v_partes := v_partes || ('Campos alterados: ' || array_to_string(v_campos, ', '));
  end if;

  if array_length(v_partes, 1) is null then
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
    array_to_string(v_partes, '; ')
  );

  return new;
end;
$$;
