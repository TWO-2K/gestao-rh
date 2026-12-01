-- Recrutador passa a poder ver (somente leitura) vagas em pendente_gerente /
-- pendente_aprovacao mesmo antes de ter um recrutador_id atribuído, para que
-- a coluna "Aguardando gerente" do Kanban não fique vazia/confusa para ele.
-- Isso não muda a policy de update: recrutador continua sem poder agir
-- nesses estados (aprovar/rejeitar continua restrito a gerente/diretoria).
drop policy if exists "vagas_select" on public.vagas;
create policy "vagas_select" on public.vagas for select to authenticated
  using (
    (
      public.fn_has_unidade_access(unidade_id)
      and (
        public.fn_is_admin()
        or public.fn_is_recrutador()
        or (situacao <> 'pendente_aprovacao' and situacao <> 'pendente_gerente')
        or gestor_id = public.fn_my_funcionario_id()
        or public.fn_is_gerente_da_unidade(unidade_id)
      )
    )
    or recrutador_id = auth.uid()
  );
