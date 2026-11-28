-- Os formulários de Cadastros já liberam criar/editar unidades, setores,
-- cargos, horários de trabalho e funcionários para o papel 'recrutador'
-- (podeEditar = admin || recrutador em cadastros/page.tsx), mas a RLS ainda
-- exigia fn_is_super_admin() (só 'admin') — resquício de
-- 20261124000013_diretoria_readonly_cadastros.sql, que restringiu a escrita
-- para tirar o acesso da diretoria. Libera também para recrutador, sem
-- devolver acesso de escrita à diretoria.
create or replace function public.fn_pode_editar_cadastros()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles where id = auth.uid() and papel in ('admin', 'recrutador')
  );
$$;

drop policy if exists "unidades_write_admin" on public.unidades;
create policy "unidades_write_admin" on public.unidades for all to authenticated
  using (public.fn_pode_editar_cadastros()) with check (public.fn_pode_editar_cadastros());

drop policy if exists "setores_write_admin" on public.setores;
create policy "setores_write_admin" on public.setores for all to authenticated
  using (public.fn_pode_editar_cadastros()) with check (public.fn_pode_editar_cadastros());

drop policy if exists "cargos_write_admin" on public.cargos;
create policy "cargos_write_admin" on public.cargos for all to authenticated
  using (public.fn_pode_editar_cadastros()) with check (public.fn_pode_editar_cadastros());

drop policy if exists "cargo_setor_write_admin" on public.cargo_setor;
create policy "cargo_setor_write_admin" on public.cargo_setor for all to authenticated
  using (public.fn_pode_editar_cadastros()) with check (public.fn_pode_editar_cadastros());

drop policy if exists "horarios_trabalho_write_admin" on public.horarios_trabalho;
create policy "horarios_trabalho_write_admin" on public.horarios_trabalho for all to authenticated
  using (public.fn_pode_editar_cadastros()) with check (public.fn_pode_editar_cadastros());

drop policy if exists "funcionarios_write_admin" on public.funcionarios;
create policy "funcionarios_write_admin" on public.funcionarios for all to authenticated
  using (public.fn_pode_editar_cadastros()) with check (public.fn_pode_editar_cadastros());
