-- Gestor passa a poder cancelar a própria solicitação de vaga enquanto ela
-- ainda não foi tratada (em_aberto, pendente_aprovacao ou pendente_gerente).
-- A policy de update continua só permitindo agir nesses 3 estados (`using`),
-- mas agora o `with check` também aceita a transição para `cancelado`.
drop policy if exists "vagas_update_gestor" on public.vagas;
create policy "vagas_update_gestor" on public.vagas for update to authenticated
  using (
    gestor_id = public.fn_my_funcionario_id()
    and situacao in ('em_aberto', 'pendente_aprovacao', 'pendente_gerente')
  )
  with check (
    gestor_id = public.fn_my_funcionario_id()
    and situacao in ('em_aberto', 'pendente_aprovacao', 'pendente_gerente', 'cancelado')
  );
