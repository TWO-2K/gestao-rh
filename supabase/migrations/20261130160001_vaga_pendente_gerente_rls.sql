-- Vaga de substituição agora nasce `pendente_gerente` em vez de `em_aberto`
-- (ver solicitarVaga em src/lib/actions/vagas.ts). Enquanto nesse estado, só
-- o gestor solicitante, admin/diretoria e o(s) gerente(s) da unidade podem
-- ver/agir sobre ela — o recrutador não, mesmo tratamento já dado hoje a
-- `pendente_aprovacao`.

create or replace function public.fn_is_gerente_da_unidade(p_unidade_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    join public.profile_unidades pu on pu.profile_id = p.id
    where p.id = auth.uid()
      and p.papel = 'gerente'
      and pu.unidade_id = p_unidade_id
  );
$$;

drop policy if exists "vagas_select" on public.vagas;
create policy "vagas_select" on public.vagas for select to authenticated
  using (
    public.fn_has_unidade_access(unidade_id)
    and (
      public.fn_is_admin()
      or (situacao <> 'pendente_aprovacao' and situacao <> 'pendente_gerente')
      or gestor_id = public.fn_my_funcionario_id()
      or public.fn_is_gerente_da_unidade(unidade_id)
    )
  );

-- `using` vale para a linha antes do update (só pode agir enquanto
-- pendente_gerente); `with check` vale para a linha resultante, que já não
-- estará mais em pendente_gerente (virou em_aberto ou rejeitado) — por isso
-- não repete essa condição, só garante que a unidade continua sendo a mesma
-- unidade do gerente.
create policy "vagas_update_gerente" on public.vagas for update to authenticated
  using (public.fn_is_gerente_da_unidade(unidade_id) and situacao = 'pendente_gerente')
  with check (public.fn_is_gerente_da_unidade(unidade_id));

-- Gestor já podia editar a própria solicitação em em_aberto/pendente_aprovacao;
-- passa a poder editar também enquanto pendente_gerente (nasce nesse status
-- quando o motivo é substituição).
drop policy if exists "vagas_update_gestor" on public.vagas;
create policy "vagas_update_gestor" on public.vagas for update to authenticated
  using (
    gestor_id = public.fn_my_funcionario_id()
    and situacao in ('em_aberto', 'pendente_aprovacao', 'pendente_gerente')
  )
  with check (
    gestor_id = public.fn_my_funcionario_id()
    and situacao in ('em_aberto', 'pendente_aprovacao', 'pendente_gerente')
  );
