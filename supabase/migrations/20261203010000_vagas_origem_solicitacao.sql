-- Sinal de origem para distinguir uma vaga nascida de solicitação de gestor
-- (fluxo solicitarVaga -> aprovação gerente/RH) de uma vaga criada direto pelo
-- recrutador. Depois que o RH libera a vaga para recrutamento, situacao vira
-- 'em_aberto' igual a uma vaga criada direto — sem essa coluna não há como
-- saber, a partir dos dados da vaga, se ela passou por aprovação do gerente.
-- Usado para travar (UI e Server Action) os campos que o gerente já aprovou
-- quando o recrutador edita a vaga.
alter table public.vagas
  add column origem_solicitacao boolean not null default false;

-- vagas_detalhada (20261201090000_coordenador_rh_gate_rls.sql) faz "select v.*",
-- então a nova coluna já aparece na view sem precisar recriá-la.
