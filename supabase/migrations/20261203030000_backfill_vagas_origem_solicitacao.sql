-- Backfill de origem_solicitacao para vagas criadas antes desta coluna existir
-- (migration 20261203010000). Não há como saber com 100% de certeza, mas o
-- historico_status é o sinal mais confiável: só o fluxo solicitarVaga passa
-- pelos estados pendente_gerente/aguardando_diretoria/aguardando_rh.
update public.vagas v
set origem_solicitacao = true
where exists (
  select 1
  from public.historico_status h
  where h.vaga_id = v.id
    and (
      h.situacao_anterior in ('pendente_gerente', 'aguardando_diretoria', 'aguardando_rh')
      or h.situacao_nova in ('pendente_gerente', 'aguardando_diretoria', 'aguardando_rh')
    )
);
