-- Gestor passa a poder ter acesso a mais de uma unidade, igual já é
-- suportado para gerente, reaproveitando profile_unidades (select em
-- profile_unidades já é liberado para o próprio profile_id desde
-- 20261123164451_init_schema.sql, não precisa de policy nova ali).
--
-- fn_is_my_unidade(unidade_id) hoje só libera a unidade do cadastro do
-- funcionário (funcionarios.unidade_id). Passa a também liberar qualquer
-- unidade vinculada ao gestor via profile_unidades.

create or replace function public.fn_is_my_unidade(p_unidade_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    join public.funcionarios f on f.id = p.funcionario_id
    where p.id = auth.uid() and f.unidade_id = p_unidade_id
  )
  or exists (
    select 1 from public.profile_unidades pu
    where pu.profile_id = auth.uid() and pu.unidade_id = p_unidade_id
  );
$$;
