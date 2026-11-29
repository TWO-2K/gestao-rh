-- A tabela profiles só contém id, nome e papel (nenhum dado sensível).
-- A policy anterior restringia o select a "self ou admin", o que fazia o
-- left join em vagas_detalhada (view security_invoker) não trazer o nome do
-- recrutador responsável para quem não fosse admin nem o próprio responsável,
-- exibindo "Ninguém ainda" mesmo com recrutador_id preenchido.
drop policy if exists "profiles_select_self_or_admin" on public.profiles;

create policy "profiles_select_authenticated" on public.profiles for select to authenticated
  using (true);
