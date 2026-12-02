-- A policy "vagas_insert" (20261123164451_init_schema.sql) libera insert em
-- public.vagas para qualquer usuário autenticado com fn_has_unidade_access(unidade_id),
-- que é true sempre que existe uma linha em profile_unidades para aquela unidade —
-- independente do papel. Gerente precisa dessa linha para ver/aprovar vagas
-- pendentes da sua unidade (fn_is_gerente_da_unidade), então acabava também
-- liberado para criar vaga diretamente (bypass da UI, que nunca lhe mostrou essa opção).
--
-- Gerente não cria vaga: isso é papel de gestor (vagas_insert_gestor) ou
-- recrutador/admin (mantidos aqui). Restringe vagas_insert para excluir
-- explicitamente o papel gerente.
drop policy if exists "vagas_insert" on public.vagas;
create policy "vagas_insert" on public.vagas for insert to authenticated
  with check (
    public.fn_has_unidade_access(unidade_id)
    and not exists (
      select 1 from public.profiles p where p.id = auth.uid() and p.papel = 'gerente'
    )
  );
