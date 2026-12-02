-- Padronização de nomenclatura: "funcionário" -> "colaborador" em todo o
-- banco (tabela, coluna, índice, constraints, policies, functions e o
-- literal de pasta usado no Storage). Sistema ainda em teste, sem dados
-- reais, momento mais barato pra fazer essa limpeza.
--
-- Renomes via ALTER TABLE/COLUMN/INDEX/CONSTRAINT/POLICY/FUNCTION são
-- resolvidos por OID no catálogo do Postgres: view vagas_detalhada e as
-- policies de vagas/historico_status que chamam fn_my_funcionario_id()
-- continuam funcionando sem precisar ser recriadas, só passam a exibir o
-- nome novo. Não editar migrations antigas já aplicadas.

-- 1. Renomes estruturais ----------------------------------------------------

alter table public.funcionarios rename to colaboradores;
alter table public.profiles rename column funcionario_id to colaborador_id;
alter index idx_funcionarios_unidade rename to idx_colaboradores_unidade;
alter table public.colaboradores rename constraint funcionarios_unidade_id_fkey to colaboradores_unidade_id_fkey;
alter table public.profiles rename constraint profiles_funcionario_id_fkey to profiles_colaborador_id_fkey;
alter policy "funcionarios_select_auth" on public.colaboradores rename to "colaboradores_select_auth";
alter policy "funcionarios_write_admin" on public.colaboradores rename to "colaboradores_write_admin";

-- 2. Rename de function (preserva OID; policies dependentes continuam ok) --

alter function public.fn_my_funcionario_id() rename to fn_my_colaborador_id;

-- 3. Corpo das functions que citam os nomes antigos como texto SQL ---------

create or replace function public.fn_my_colaborador_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select colaborador_id from public.profiles where id = auth.uid();
$$;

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
    join public.colaboradores f on f.id = p.colaborador_id
    where p.id = auth.uid() and f.unidade_id = p_unidade_id
  )
  or exists (
    select 1 from public.profile_unidades pu
    where pu.profile_id = auth.uid() and pu.unidade_id = p_unidade_id
  );
$$;

create or replace function public.fn_definir_minha_assinatura(p_path text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_colaborador_id uuid := public.fn_my_colaborador_id();
begin
  if v_colaborador_id is null then
    raise exception 'Seu usuário não está vinculado a um colaborador.';
  end if;

  update public.colaboradores set assinatura_path = p_path where id = v_colaborador_id;
end;
$$;

create or replace function public.fn_remover_minha_assinatura()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_colaborador_id uuid := public.fn_my_colaborador_id();
  v_path text;
begin
  if v_colaborador_id is null then
    raise exception 'Seu usuário não está vinculado a um colaborador.';
  end if;

  select assinatura_path into v_path from public.colaboradores where id = v_colaborador_id;
  update public.colaboradores set assinatura_path = null where id = v_colaborador_id;
  return v_path;
end;
$$;

create or replace function public.fn_verificar_vencimento_experiencia()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v record;
  v_tipo text;
  v_periodo_label text;
  v_dias int;
  v_titulo text;
  v_mensagem text;
begin
  for v in (
    select vd.id, vd.numero, vd.cargo_nome, vd.gestor_id, vd.recrutador_id,
      1 as periodo, vd.periodo_experiencia_1 as periodo_data
    from public.vagas_detalhada vd
    where vd.situacao = 'fechado'
      and vd.experiencia_1_status = 'pendente'
      and vd.periodo_experiencia_1 is not null
      and vd.periodo_experiencia_1 - current_date <= 7
      and not exists (
        select 1 from public.notificacoes n
        where n.vaga_id = vd.id and n.tipo = 'experiencia_1_vencendo'
      )

    union all

    select vd.id, vd.numero, vd.cargo_nome, vd.gestor_id, vd.recrutador_id,
      2 as periodo, vd.periodo_experiencia_2 as periodo_data
    from public.vagas_detalhada vd
    where vd.situacao = 'fechado'
      and vd.experiencia_2_status = 'pendente'
      and vd.periodo_experiencia_2 is not null
      and vd.periodo_experiencia_2 - current_date <= 7
      and not exists (
        select 1 from public.notificacoes n
        where n.vaga_id = vd.id and n.tipo = 'experiencia_2_vencendo'
      )
  )
  loop
    v_dias := v.periodo_data - current_date;
    v_tipo := 'experiencia_' || v.periodo || '_vencendo';
    v_periodo_label := case v.periodo when 1 then '1º período' else '2º período' end;
    v_titulo := 'Período de experiência vencendo';
    v_mensagem := format(
      'Vaga de %s (nº %s): o %s de experiência %s. Decida pela efetivação ou desligamento.',
      coalesce(v.cargo_nome, 'vaga'),
      v.numero,
      v_periodo_label,
      case
        when v_dias < 0 then 'venceu há ' || abs(v_dias) || ' dia(s)'
        when v_dias = 0 then 'vence hoje'
        else 'vence em ' || v_dias || ' dia(s)'
      end
    );

    if v.recrutador_id is not null then
      perform public.fn_criar_notificacao(v.recrutador_id, v_tipo, v_titulo, v_mensagem, v.id);
    else
      perform public.fn_notificar_por_papel('admin', v_tipo, v_titulo, v_mensagem, v.id);
      perform public.fn_notificar_por_papel('diretoria', v_tipo, v_titulo, v_mensagem, v.id);
    end if;

    if v.gestor_id is not null then
      insert into public.notificacoes (destinatario_id, tipo, titulo, mensagem, vaga_id)
      select p.id, v_tipo, v_titulo, v_mensagem, v.id
      from public.profiles p
      where p.colaborador_id = v.gestor_id;
    end if;
  end loop;
end;
$$;

create or replace function public.fn_guard_profiles_papel_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  acting_papel public.papel_usuario;
begin
  if auth.uid() is null then
    return new;
  end if;

  if new.papel is distinct from old.papel or new.colaborador_id is distinct from old.colaborador_id then
    select papel into acting_papel from public.profiles where id = auth.uid();

    if acting_papel is null or acting_papel not in ('admin', 'diretoria') then
      raise exception 'Sem permissão para alterar papel ou colaborador vinculado.';
    end if;

    if acting_papel = 'diretoria' and (new.papel = 'admin' or old.papel = 'admin') then
      raise exception 'Diretoria não pode criar ou alterar usuários administradores.';
    end if;
  end if;

  return new;
end;
$$;

-- 4. Policies de Storage (bucket assinaturas) -------------------------------
-- O literal 'funcionarios' é um valor de dado (prefixo de pasta), não um
-- identificador de catálogo — precisa de drop + create, não é renomeado
-- automaticamente como tabela/coluna/function.

drop policy "storage_assinaturas_insert_own" on storage.objects;
create policy "storage_assinaturas_insert_own" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'assinaturas'
    and (storage.foldername(name))[1] = 'colaboradores'
    and (storage.foldername(name))[2] = public.fn_my_colaborador_id()::text
  );

drop policy "storage_assinaturas_update_own" on storage.objects;
create policy "storage_assinaturas_update_own" on storage.objects for update to authenticated
  using (
    bucket_id = 'assinaturas'
    and (storage.foldername(name))[1] = 'colaboradores'
    and (storage.foldername(name))[2] = public.fn_my_colaborador_id()::text
  )
  with check (
    bucket_id = 'assinaturas'
    and (storage.foldername(name))[1] = 'colaboradores'
    and (storage.foldername(name))[2] = public.fn_my_colaborador_id()::text
  );

drop policy "storage_assinaturas_delete_own" on storage.objects;
create policy "storage_assinaturas_delete_own" on storage.objects for delete to authenticated
  using (
    bucket_id = 'assinaturas'
    and (storage.foldername(name))[1] = 'colaboradores'
    and (storage.foldername(name))[2] = public.fn_my_colaborador_id()::text
  );
