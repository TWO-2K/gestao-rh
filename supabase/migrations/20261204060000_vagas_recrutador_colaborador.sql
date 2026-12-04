-- Etapa 4 (final) do plano de padronização de autoria em colaboradores
-- (docs/plano-migracao-colaboradores.md): migra vagas.recrutador_id de profiles.id para
-- colaboradores.id. Junto, na mesma transação (são todos objetos de banco, sem razão para
-- separar): a policy de RLS, a view vagas_detalhada, as 3 funções de notificação de
-- SLA/experiência e a função de histórico de edição, que hoje comparam/leem recrutador_id
-- assumindo que é profiles.id.
--
-- Risco residual (não eliminável por esta migration): as Server Actions que gravam
-- recrutador_id (criar/editar/assumir/liberar/importar vaga) vivem no código da aplicação,
-- não no banco — então existe uma janela entre esta migration e o deploy do código novo em
-- que essas ações falham com violação de FK. Mitigado aplicando a migration e fazendo o
-- deploy em sequência rápida.
--
-- Rollback em supabase/rollbacks/20261204060000_rollback_vagas_recrutador_colaborador.sql.

-- A policy e a view dependem da coluna recrutador_id (erro 2BP01 ao tentar dropar a coluna
-- com elas vivas) — precisam cair antes da coluna mudar, e são recriadas depois.
drop policy if exists "vagas_select" on public.vagas;
drop view public.vagas_detalhada;

alter table public.vagas
  add column recrutador_id_colaborador uuid references public.colaboradores(id);

update public.vagas
set recrutador_id_colaborador = (
  select colaborador_id from public.profiles where id = vagas.recrutador_id
)
where recrutador_id is not null;

alter table public.vagas drop column recrutador_id;

alter table public.vagas
  rename column recrutador_id_colaborador to recrutador_id;

-- RLS: único lugar que comparava recrutador_id = auth.uid().
create policy "vagas_select" on public.vagas for select to authenticated
  using (
    (
      public.fn_has_unidade_access(unidade_id)
      and (
        public.fn_is_admin()
        or public.fn_is_recrutador()
        or public.fn_is_coordenador_rh()
        or (situacao not in ('aguardando_diretoria', 'pendente_gerente', 'aguardando_rh'))
        or gestor_id = public.fn_my_colaborador_id()
        or public.fn_is_gerente_da_unidade(unidade_id)
      )
    )
    or recrutador_id = public.fn_my_colaborador_id()
  );

-- View: colapsa o join de 2 saltos (profiles -> colaboradores) para 1 salto direto, mesmo
-- padrão já usado para gestor_id/g.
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
left join public.colaboradores pf on pf.id = v.recrutador_id
left join public.colaboradores g on g.id = v.gestor_id;

grant select on public.vagas_detalhada to authenticated;

-- 3 funções de notificação: trocam o insert direto de recrutador_id em
-- fn_criar_notificacao (que espera profiles.id) pelo mesmo padrão de resolução
-- colaborador_id -> profile.id já usado para gestor_id nesta mesma função.

create or replace function public.fn_verificar_vencimento_experiencia()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v record;
  v_tipo text;
  v_periodo_label text;
  v_dias int;
  v_titulo text;
  v_mensagem text;
begin
  for v in (
    select vd.id, vd.numero, vd.cargo_nome, vd.gestor_id, vd.recrutador_id,
      1 as periodo, vd.periodo_experiencia_1 as periodo_data
    from public.vagas_detalhada vd
    where vd.situacao = 'fechado'
      and vd.experiencia_1_status = 'pendente'
      and vd.periodo_experiencia_1 is not null
      and vd.periodo_experiencia_1 - current_date <= 7
      and not exists (
        select 1 from public.notificacoes n
        where n.vaga_id = vd.id and n.tipo = 'experiencia_1_vencendo'
      )

    union all

    select vd.id, vd.numero, vd.cargo_nome, vd.gestor_id, vd.recrutador_id,
      2 as periodo, vd.periodo_experiencia_2 as periodo_data
    from public.vagas_detalhada vd
    where vd.situacao = 'fechado'
      and vd.experiencia_2_status = 'pendente'
      and vd.periodo_experiencia_2 is not null
      and vd.periodo_experiencia_2 - current_date <= 7
      and not exists (
        select 1 from public.notificacoes n
        where n.vaga_id = vd.id and n.tipo = 'experiencia_2_vencendo'
      )
  )
  loop
    v_dias := v.periodo_data - current_date;
    v_tipo := 'experiencia_' || v.periodo || '_vencendo';
    v_periodo_label := case v.periodo when 1 then '1º período' else '2º período' end;
    v_titulo := 'Período de experiência vencendo';
    v_mensagem := format(
      'Vaga de %s (nº %s): o %s de experiência %s. Decida pela efetivação ou desligamento.',
      coalesce(v.cargo_nome, 'vaga'),
      v.numero,
      v_periodo_label,
      case
        when v_dias < 0 then 'venceu há ' || abs(v_dias) || ' dia(s)'
        when v_dias = 0 then 'vence hoje'
        else 'vence em ' || v_dias || ' dia(s)'
      end
    );

    if v.recrutador_id is not null then
      insert into public.notificacoes (destinatario_id, tipo, titulo, mensagem, vaga_id)
      select p.id, v_tipo, v_titulo, v_mensagem, v.id
      from public.profiles p
      where p.colaborador_id = v.recrutador_id;
    else
      perform public.fn_notificar_por_papel('admin', v_tipo, v_titulo, v_mensagem, v.id);
      perform public.fn_notificar_por_papel('diretoria', v_tipo, v_titulo, v_mensagem, v.id);
    end if;

    if v.gestor_id is not null then
      insert into public.notificacoes (destinatario_id, tipo, titulo, mensagem, vaga_id)
      select p.id, v_tipo, v_titulo, v_mensagem, v.id
      from public.profiles p
      where p.colaborador_id = v.gestor_id;
    end if;
  end loop;
end;
$$;

create or replace function public.fn_verificar_sla_vencendo()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v record;
  v_tipo text := 'vaga_sla_vencendo';
  v_dias_restantes int;
  v_titulo text;
  v_mensagem text;
begin
  for v in (
    select vd.id, vd.numero, vd.cargo_nome, vd.unidade_nome, vd.recrutador_id,
      (vd.sla_dias - vd.dias_em_aberto) as dias_restantes
    from public.vagas_detalhada vd
    where vd.situacao = 'em_aberto'
      and not vd.suspensa
      and vd.status_sla = 'no_prazo'
      and (vd.sla_dias - vd.dias_em_aberto) between 0 and 3
      and not exists (
        select 1 from public.notificacoes n
        where n.vaga_id = vd.id and n.tipo = v_tipo
      )
  )
  loop
    v_dias_restantes := v.dias_restantes;
    v_titulo := 'SLA da vaga perto de vencer';
    v_mensagem := format(
      'Vaga de %s (nº %s, %s): %s. Priorize o fechamento para não atrasar.',
      coalesce(v.cargo_nome, 'vaga'),
      v.numero,
      coalesce(v.unidade_nome, 'unidade'),
      case
        when v_dias_restantes = 0 then 'o SLA vence hoje'
        when v_dias_restantes = 1 then 'falta 1 dia para o SLA vencer'
        else 'faltam ' || v_dias_restantes || ' dias para o SLA vencer'
      end
    );

    if v.recrutador_id is not null then
      insert into public.notificacoes (destinatario_id, tipo, titulo, mensagem, vaga_id)
      select p.id, v_tipo, v_titulo, v_mensagem, v.id
      from public.profiles p
      where p.colaborador_id = v.recrutador_id;
    else
      perform public.fn_notificar_por_papel('admin', v_tipo, v_titulo, v_mensagem, v.id);
      perform public.fn_notificar_por_papel('diretoria', v_tipo, v_titulo, v_mensagem, v.id);
    end if;
  end loop;
end;
$$;

create or replace function public.fn_verificar_sla_atrasado()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v record;
  v_tipo text := 'vaga_sla_atrasada';
  v_titulo text;
  v_mensagem text;
begin
  for v in (
    select vd.id, vd.numero, vd.cargo_nome, vd.unidade_nome, vd.recrutador_id,
      (vd.dias_em_aberto - vd.sla_dias) as dias_atraso
    from public.vagas_detalhada vd
    where vd.situacao = 'em_aberto'
      and not vd.suspensa
      and vd.status_sla = 'em_atraso'
      and not exists (
        select 1 from public.notificacoes n
        where n.vaga_id = vd.id and n.tipo = v_tipo
      )
  )
  loop
    v_titulo := 'Vaga atrasou o SLA';
    v_mensagem := format(
      'Vaga de %s (nº %s, %s) está em atraso: %s dia(s) além do prazo de SLA.',
      coalesce(v.cargo_nome, 'vaga'),
      v.numero,
      coalesce(v.unidade_nome, 'unidade'),
      v.dias_atraso
    );

    if v.recrutador_id is not null then
      insert into public.notificacoes (destinatario_id, tipo, titulo, mensagem, vaga_id)
      select p.id, v_tipo, v_titulo, v_mensagem, v.id
      from public.profiles p
      where p.colaborador_id = v.recrutador_id;
    else
      perform public.fn_notificar_por_papel('admin', v_tipo, v_titulo, v_mensagem, v.id);
    end if;

    perform public.fn_notificar_por_papel('diretoria', v_tipo, v_titulo, v_mensagem, v.id);
  end loop;
end;
$$;

-- Histórico de edição: troca o lookup de nome para colaboradores (direto, já que
-- recrutador_id passa a ser colaboradores.id) e corrige de passagem um bug pré-existente
-- (profiles.nome não existe mais desde 20261201010000_remover_profiles_nome.sql).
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
      v_msg_recrutador := 'Vaga assumida';
    elsif new.recrutador_id is null then
      v_msg_recrutador := 'Vaga liberada';
    else
      select nome into v_nome_antigo from public.colaboradores where id = old.recrutador_id;
      select nome into v_nome_novo from public.colaboradores where id = new.recrutador_id;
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
