-- profiles.nome era uma cópia de funcionarios.nome, gravada só na criação do
-- usuário (criarUsuario) e nunca sincronizada depois — editar o funcionário
-- não refletia no nome do usuário, e vice-versa. Como todo profile hoje é
-- criado a partir de um funcionário (não existe self-signup no app), o nome
-- passa a vir sempre de funcionarios.nome via profiles.funcionario_id.

create or replace function public.fn_handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, papel)
  values (
    new.id,
    coalesce((new.raw_user_meta_data->>'papel')::public.papel_usuario, 'recrutador')
  );
  return new;
end;
$$;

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

alter table public.profiles drop column nome;
