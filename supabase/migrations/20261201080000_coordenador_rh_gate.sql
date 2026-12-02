-- Novo gate de aprovação: depois que o gerente aprova uma substituição ou a
-- diretoria aprova um aumento de quadro, a vaga não vai mais direto para
-- em_aberto — ela passa por uma validação do(a) Coordenador(a) de RH
-- (novo papel 'coordenador_rh'), só então entrando de fato em recrutamento.
-- Isso evita que o próprio recrutador que vai trabalhar a vaga seja quem a
-- libera.

alter type public.papel_usuario add value 'coordenador_rh';
alter type public.situacao_vaga add value 'aguardando_rh';
