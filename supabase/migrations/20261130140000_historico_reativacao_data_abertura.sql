-- Reativar (alterarSuspensaoVaga) uma vaga em_aberto agora também atualiza
-- data_abertura pra data da reativação, já que o relógio do SLA não deve
-- contar os dias em que a vaga ficou suspensa. Como essa troca acontece no
-- mesmo update que muda `suspensa`, fn_registrar_historico_edicao não loga
-- (ela dá early-return quando suspensa muda, pra não duplicar com o evento de
-- suspensão) — por isso o evento de suspensão passa a mencionar a troca.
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
      auth.uid(),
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
