-- Registro de tentativas de envio de push. Serve para auditar se o nosso
-- servidor realmente tentou/conseguiu enviar — a entrega final no dispositivo
-- do destinatário depende do serviço de push do navegador/SO, que fica fora
-- do nosso controle e não é coberto por este log.
create table public.push_entregas (
  id uuid primary key default gen_random_uuid(),
  destinatario_id uuid not null references public.profiles(id) on delete cascade,
  titulo text not null,
  mensagem text not null,
  status text not null check (status in ('enviado', 'parcial', 'falhou', 'sem_subscription')),
  total_subscriptions integer not null default 0,
  sucesso_subscriptions integer not null default 0,
  erro text,
  created_at timestamptz not null default now()
);

create index idx_push_entregas_destinatario on public.push_entregas (destinatario_id, created_at desc);
create index idx_push_entregas_created on public.push_entregas (created_at desc);

alter table public.push_entregas enable row level security;

-- Só admin/diretoria vê (tela de Configurações). Sem policy de insert para
-- authenticated: quem grava é sempre o client admin (service role) dentro de
-- enviarPush/enviarPushPorPapel, que ignora RLS.
create policy "push_entregas_select_admin" on public.push_entregas for select to authenticated
  using (fn_is_admin());
