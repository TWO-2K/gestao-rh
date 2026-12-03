-- "select v.*" numa view é expandido para a lista de colunas no momento do
-- CREATE VIEW: adicionar origem_solicitacao em public.vagas (migration
-- 20261203010000) não a trouxe automaticamente para vagas_detalhada. Recria a
-- view (mesmo corpo de 20261201090000_coordenador_rh_gate_rls.sql) para que
-- ela volte a expandir v.* com a coluna nova incluída.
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
left join public.colaboradores pf on pf.id = p.colaborador_id
left join public.colaboradores g on g.id = v.gestor_id;

grant select on public.vagas_detalhada to authenticated;
