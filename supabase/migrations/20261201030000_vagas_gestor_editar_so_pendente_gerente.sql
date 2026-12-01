-- O gestor só pode editar ou cancelar a própria solicitação enquanto ela
-- ainda não foi aprovada pelo gerente (situacao = 'pendente_gerente'). Depois
-- que o gerente aprova (em_aberto) ou que ela vai para a diretoria
-- (pendente_aprovacao), os dados já foram validados e a solicitação já está
-- em andamento, então o gestor não pode mais editar nem cancelar.
drop policy if exists "vagas_update_gestor" on public.vagas;
create policy "vagas_update_gestor" on public.vagas for update to authenticated
  using (
    gestor_id = public.fn_my_funcionario_id()
    and situacao = 'pendente_gerente'
  )
  with check (
    gestor_id = public.fn_my_funcionario_id()
    and situacao in ('pendente_gerente', 'cancelado')
  );
