-- Padroniza o nome do status: igual a 'pendente_gerente', o estado de espera
-- pela diretoria passa a se chamar 'aguardando_diretoria' em vez de
-- 'pendente_aprovacao'. É só uma renomeação de rótulo do enum — dados
-- existentes e policies/triggers que comparam por valor do enum continuam
-- funcionando sem alteração, pois apontam para o mesmo valor interno.
alter type public.situacao_vaga rename value 'pendente_aprovacao' to 'aguardando_diretoria';
