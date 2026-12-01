-- dias_em_aberto/status_sla não devem existir enquanto a vaga ainda não entrou
-- em recrutamento ativo (pendente_gerente/pendente_aprovacao): o relógio do SLA
-- só começa a correr quando a vaga é aprovada e vira em_aberto. Antes disso,
-- mostrar "no_prazo" é enganoso, pois sugere que o SLA já está contando contra
-- o recrutador, quando na verdade a vaga ainda está em aprovação interna.
drop view public.vagas_detalhada;

create view public.vagas_detalhada
with (security_invoker = true)
as
select
  v.*,
  case
    when v.situacao in ('cancelado', 'pendente_gerente', 'pendente_aprovacao') then null
    else (coalesce(v.data_fechamento, current_date) - v.data_abertura)
  end as dias_em_aberto,
  case
    when v.suspensa and v.situacao = 'em_aberto' then 'suspenso'
    when v.situacao in ('cancelado', 'pendente_gerente', 'pendente_aprovacao') then null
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
