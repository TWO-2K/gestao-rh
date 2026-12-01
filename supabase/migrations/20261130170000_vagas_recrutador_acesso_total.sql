-- Recrutador deve ver/abrir vagas de TODAS as unidades, sem precisar de
-- vínculo em profile_unidades (diferente de gerente, que é por unidade
-- específica). fn_has_unidade_access passa a liberar por papel, igual já
-- faz para admin/diretoria via fn_is_admin().
--
-- Esta migration também restaura a cláusula `or recrutador_id = auth.uid()`
-- que tinha sido adicionada em 20261126000018_vaga_select_proprio_recrutador.sql
-- e foi perdida quando 20261130160001_vaga_pendente_gerente_rls.sql recriou
-- a policy vagas_select do zero.

create or replace function public.fn_has_unidade_access(p_unidade_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.fn_is_admin()
    or public.fn_is_recrutador()
    or exists (
      select 1 from public.profile_unidades pu
      where pu.profile_id = auth.uid() and pu.unidade_id = p_unidade_id
    );
$$;

drop policy if exists "vagas_select" on public.vagas;
create policy "vagas_select" on public.vagas for select to authenticated
  using (
    (
      public.fn_has_unidade_access(unidade_id)
      and (
        public.fn_is_admin()
        or (situacao <> 'pendente_aprovacao' and situacao <> 'pendente_gerente')
        or gestor_id = public.fn_my_funcionario_id()
        or public.fn_is_gerente_da_unidade(unidade_id)
      )
    )
    or recrutador_id = auth.uid()
  );
