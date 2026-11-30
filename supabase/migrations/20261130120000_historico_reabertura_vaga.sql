-- Reabrir uma vaga fechada (alterarSituacaoVaga) agora limpa candidato_aprovado,
-- data_admissao e data_fechamento, já que esses dados pertencem ao fechamento
-- anterior. Para não perder essa informação, o evento de situação da reabertura
-- passa a registrar no histórico quem era o(a) candidato(a) e as datas que
-- estavam preenchidas antes da limpeza (lidas de OLD, antes do update).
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
    values (new.id, null, new.situacao, auth.uid());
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
    values (new.id, old.situacao, new.situacao, auth.uid(), v_observacao);
  end if;

  return new;
end;
$$;
