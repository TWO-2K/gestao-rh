-- Etapa 3 do plano de padronização de autoria em colaboradores
-- (docs/plano-migracao-colaboradores.md): migra historico_status.alterado_por de
-- profiles.id para colaboradores.id, e as 3 funções de trigger que gravam essa coluna
-- passam a usar fn_my_colaborador_id() em vez de auth.uid(). Coluna e funções mudam na
-- mesma transação para não haver janela em que uma trigger grave profile.id numa coluna
-- que já referencia colaboradores (causaria violação de FK em toda mudança de vaga).
--
-- Rollback em supabase/rollbacks/20261204050000_rollback_historico_status_colaborador.sql.
alter table public.historico_status
  add column alterado_por_colaborador uuid references public.colaboradores(id);

update public.historico_status
set alterado_por_colaborador = (
  select colaborador_id from public.profiles where id = historico_status.alterado_por
)
where alterado_por is not null;

alter table public.historico_status drop column alterado_por;

alter table public.historico_status
  rename column alterado_por_colaborador to alterado_por;

create or replace function public.fn_registrar_historico_situacao()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_observacao text;
begin
  if (tg_op = 'INSERT') then
    insert into public.historico_status (vaga_id, situacao_anterior, situacao_nova, alterado_por)
    values (new.id, null, new.situacao, public.fn_my_colaborador_id());
    return new;
  end if;

  if (old.situacao is distinct from new.situacao) then
    v_observacao := case
      when new.situacao = 'fechado' then
        'Candidato(a): ' || coalesce(new.candidato_aprovado, '—')
          || ' · Admissão: ' || coalesce(to_char(new.data_admissao, 'DD/MM/YYYY'), '—')
      when new.situacao = 'cancelado' then new.observacoes
      when new.situacao = 'em_aberto' and old.situacao = 'fechado' then
        'Vaga reaberta — candidato(a) anterior: ' || coalesce(old.candidato_aprovado, '—')
          || ' · Admissão anterior: ' || coalesce(to_char(old.data_admissao, 'DD/MM/YYYY'), '—')
          || ' · Fechamento anterior: ' || coalesce(to_char(old.data_fechamento, 'DD/MM/YYYY'), '—')
      else null
    end;

    insert into public.historico_status (vaga_id, situacao_anterior, situacao_nova, alterado_por, observacao)
    values (new.id, old.situacao, new.situacao, public.fn_my_colaborador_id(), v_observacao);
  end if;

  return new;
end;
$$;

create or replace function public.fn_registrar_historico_suspensao()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if (old.suspensa is distinct from new.suspensa) then
    insert into public.historico_status
      (vaga_id, situacao_anterior, situacao_nova, alterado_por, tipo_evento, observacao)
    values (
      new.id,
      new.situacao,
      new.situacao,
      public.fn_my_colaborador_id(),
      'suspensao',
      case
        when new.suspensa then
          'Vaga suspensa' || case when new.motivo_suspensao is not null then ': ' || new.motivo_suspensao else '' end
        when old.data_abertura is distinct from new.data_abertura then
          'Vaga reativada — data de abertura atualizada para ' || to_char(new.data_abertura, 'DD/MM/YYYY')
        else 'Vaga reativada'
      end
    );
  end if;
  return new;
end;
$$;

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
    public.fn_my_colaborador_id(),
    'edicao',
    array_to_string(v_partes, '; ')
  );

  return new;
end;
$$;
