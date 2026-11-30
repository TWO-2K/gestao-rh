-- Agora é possível suspender uma vaga fechada (pausa temporária do processo de
-- admissão, mantendo candidato/datas de fechamento intactos). Antes disso,
-- status_sla virava 'suspenso' sempre que suspensa = true, mesmo em vaga
-- fechada — sobrescrevendo o SLA (no_prazo/em_atraso) já congelado no
-- fechamento, que é informação histórica e não deveria ser escondida.
-- status_sla só deve refletir "suspenso" enquanto a vaga está em_aberto, que é
-- o único caso em que suspender de fato pausa o SLA.
drop view public.vagas_detalhada;

create view public.vagas_detalhada
with (security_invoker = true)
as
select
  v.*,
  case
    when v.situacao = 'cancelado' then null
    else (coalesce(v.data_fechamento, current_date) - v.data_abertura)
  end as dias_em_aberto,
  case
    when v.suspensa and v.situacao = 'em_aberto' then 'suspenso'
    when v.situacao = 'cancelado' then null
    when (coalesce(v.data_fechamento, current_date) - v.data_abertura) > v.sla_dias then 'em_atraso'
    else 'no_prazo'
  end as status_sla,
  u.nome as unidade_nome,
  c.nome as cargo_nome,
  s.nome as setor_nome,
  h.nome as horario_trabalho_nome,
  p.nome as recrutador_nome,
  g.nome as gestor_nome
from public.vagas v
join public.unidades u on u.id = v.unidade_id
join public.cargos c on c.id = v.cargo_id
join public.setores s on s.id = v.setor_id
left join public.horarios_trabalho h on h.id = v.horario_trabalho_id
left join public.profiles p on p.id = v.recrutador_id
left join public.funcionarios g on g.id = v.gestor_id;

grant select on public.vagas_detalhada to authenticated;
