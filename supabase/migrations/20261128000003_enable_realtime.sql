-- Habilita Supabase Realtime (Postgres Changes) para as tabelas que precisam
-- de atualização em tempo real na UI sem F5. Postgres Changes respeita RLS:
-- cada cliente só recebe eventos de linhas que sua policy de SELECT permite.
--
-- Escopo inicial: notificacoes e vagas. O mesmo padrão pode ser estendido
-- depois para funcionarios/usuarios/cargos/unidades se necessário.
alter publication supabase_realtime add table public.notificacoes;
alter publication supabase_realtime add table public.vagas;
