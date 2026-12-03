-- A constraint unique(endpoint) permitia que, ao ativar push em um navegador já
-- usado por outra conta, o upsert de salvarPushSubscription reatribuísse
-- silenciosamente a linha existente (mesmo endpoint) para o novo profile_id,
-- fazendo a conta anterior perder a subscription sem aviso. Trocar para
-- unique(profile_id, endpoint) permite que cada conta tenha sua própria linha
-- mesmo compartilhando o mesmo navegador/endpoint.
alter table public.push_subscriptions drop constraint push_subscriptions_endpoint_key;
alter table public.push_subscriptions add constraint push_subscriptions_profile_endpoint_key
  unique (profile_id, endpoint);
