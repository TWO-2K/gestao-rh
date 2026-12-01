-- Primeira etapa do fluxo de aprovação de vagas de substituição: antes de ir
-- ao recrutador, a solicitação passa pelo Gerente da Unidade. Precisa de um
-- novo valor de situacao_vaga; fica em migration própria porque um valor de
-- enum adicionado via ALTER TYPE não pode ser usado na mesma transação em
-- que foi criado (as policies que o referenciam vêm na migration seguinte).

alter type public.situacao_vaga add value 'pendente_gerente';
