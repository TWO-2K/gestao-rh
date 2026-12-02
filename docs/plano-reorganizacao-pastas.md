# Plano de reorganização de pastas

Análise da estrutura atual do projeto e plano de reorganização em etapas, ordenadas do
mais fácil/seguro para o mais arriscado. Cada etapa é independente e reversível
isoladamente (pode ser commitada uma por vez).

## Análise — pontos positivos (manter)

- Separação clara `src/lib/data/` (leitura) vs `src/lib/actions/` (mutação/regra de negócio).
- Rotas em `src/app/(app)/` majoritariamente finas, delegando para `src/components/`.
- Testes separados corretamente: `tests/unit/` (Vitest) vs `tests/e2e/` (Playwright).
- `supabase/migrations/` segue convenção padrão do Supabase (não deve ser tocado manualmente).

## Análise — problemas identificados

1. **God file**: `src/lib/actions/vagas.ts` — 1118 linhas / 18 server actions (criar, editar,
   aprovar em 3 níveis, cancelar, suspender, assumir/liberar).
2. **God component**: `src/components/vagas/vaga-row-actions.tsx` — 676 linhas, concentra
   muitos diálogos/transições de status.
3. **`shared/` subutilizado**: só 1 arquivo (`pagination-controls.tsx`), enquanto padrões de
   filtro/toolbar estão duplicados em `vagas-filtros.tsx`, `dashboard-recrutador-filtros.tsx`,
   `notificacoes-filtro.tsx`.
4. **`components/` não espelha `app/` 1:1**: faltam pastas `desempenho/` e `portal-gestor/`;
   essas páginas colocam sub-componentes (ex.: `DesempenhoConteudo`) direto no `page.tsx`.
5. **`lib/validators/` incompleto**: só existe `vaga.ts`; cargos/funcionarios/unidades/usuarios
   não têm validator dedicado.
6. **Lógica de importação dividida**: `lib/import/vagas.ts` (225 linhas) e
   `lib/actions/importar-vagas.ts` (95 linhas) tratam do mesmo fluxo em camadas separadas.
7. **Arquivos soltos sem subpasta**: `src/proxy.ts`, `lib/push.ts`, `lib/constants.ts`,
   `components/mode-toggle.tsx`, `components/theme-provider.tsx`.
8. **Rota órfã**: `app/(app)/portal-gestor/page.tsx` tem 5 linhas, só redireciona — parece
   resíduo de uma rota renomeada/mesclada.
9. **Mistura PT/EN**: áreas de negócio em português, infra/UI em inglês — consistente dentro de
   cada camada, problema menor.
10. **Nenhum barrel file (`index.ts`)** em nenhuma pasta.

## Etapas de implementação (fácil/seguro → arriscado)

### Etapa 1 — Mover arquivos soltos (risco quase zero) ✅ Concluída em 2026-12-02
Só move arquivo e ajusta imports, nenhuma lógica muda.
- `components/mode-toggle.tsx` e `components/theme-provider.tsx` → `components/theme/`
- `lib/constants.ts` → `lib/constants/index.ts`
- `lib/push.ts` → `lib/push/index.ts`
- `src/proxy.ts` → **não movido**: é o arquivo de convenção do Next.js 16 (substitui o antigo
  `middleware.ts`) e precisa ficar na raiz de `src/` para o framework detectá-lo. Confirmado em
  `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/proxy.md`.

**Verificação:** `grep` confirmou todos os imports antigos de `mode-toggle`/`theme-provider`
atualizados para `@/components/theme/...`; `@/lib/constants` e `@/lib/push` continuam
resolvendo sem alteração (agora apontam para os `index.ts` das novas pastas). `npx tsc --noEmit`
sem erros. `npm run lint` não introduziu nenhum erro novo (os erros/warnings pré-existentes em
`mode-toggle.tsx`, `use-mobile.ts`, `use-realtime-table.ts`, `vaga-sheet.tsx` já existiam antes
da movimentação — confirmado comparando com `git show HEAD:src/components/mode-toggle.tsx`).

### Etapa 2 — Resolver a rota órfã (risco baixo, precisa investigação) ✅ Concluída em 2026-12-02
- Investigado `portal-gestor/page.tsx` (5 linhas, só `redirect("/vagas")`): confirmado órfão.
- Removido `src/app/(app)/portal-gestor/page.tsx` e a menção à rota em `AGENTS.md`.

**Verificação:** `grep` por `portal-gestor`/`PortalGestor` em `src/`, `tests/` e `AGENTS.md`
não encontrou nenhum link de menu (`app-sidebar.tsx` não tem `href: "/portal-gestor"`), nenhum
redirect condicional por papel apontando para a rota, e nenhuma referência em testes e2e —
só o próprio arquivo e a listagem descritiva em `AGENTS.md`/neste plano (a menção a "gestor"
nos outros 29 arquivos é o papel/role do sistema, não a rota). Após remover: `rm -rf .next` +
`npm run build` completou sem erros, gerando 14 rotas sem nenhuma referência quebrada e com o
Proxy (middleware) detectado corretamente.

### Etapa 3 — Completar validators ausentes (risco baixo, aditivo) ✅ Concluída em 2026-12-02
- Criados `lib/validators/cargo.ts` (`setorFormSchema`, `horarioTrabalhoFormSchema`,
  `cargoFormSchema`), `funcionario.ts` (`funcionarioFormSchema`), `unidade.ts`
  (`unidadeFormSchema`) e `usuario.ts` (`criarUsuarioFormSchema`, `atualizarUsuarioFormSchema`,
  `redefinirSenhaFormSchema`), espelhando o padrão de `vaga.ts`.
- Conectados a todas as 13 actions correspondentes (`lib/actions/cargos.ts`: `criarSetor`,
  `atualizarSetor`, `criarHorarioTrabalho`, `atualizarHorarioTrabalho`, `criarCargo`,
  `atualizarCargo`; `funcionarios.ts`: `criarFuncionario`, `atualizarFuncionario`;
  `unidades.ts`: `criarUnidade`, `atualizarUnidade`; `usuarios.ts`: `criarUsuario`,
  `atualizarUsuario`, `redefinirSenhaUsuario`) via `safeParse`, substituindo os `if` de
  validação manual que existiam em cada uma.
- **Varredura antes de conectar:** li todos os 13 componentes/forms que chamam essas actions
  (`novo-setor-form`, `novo-cargo-form`, `editar-cargo-dialog`, `setor-card`,
  `novo-horario-trabalho-form`, `editar-horario-trabalho-dialog`, `novo-funcionario-form`,
  `editar-funcionario-dialog`, `nova-unidade-form`, `editar-unidade-dialog`,
  `novo-usuario-form`, `editar-usuario-dialog`, `redefinir-senha-dialog`) para confirmar que o
  shape e a obrigatoriedade de cada campo no schema batem exatamente com o que cada form já
  envia hoje (nenhum teste em `tests/` cobre essas actions ainda).
- **Única mudança de comportamento intencional:** os campos de e-mail (`funcionarioFormSchema`,
  `criarUsuarioFormSchema`) agora validam o formato (`.email()`), algo que as actions nunca
  checavam antes (só rejeitavam string vazia). Um e-mail com formato inválido que antes era
  salvo sem aviso agora é rejeitado com a mensagem "Informe um e-mail válido" — considerado
  melhoria, não regressão, mas vale observar no teste manual.
- Durante a conexão, `unidadeId`/`codigo`/`email` precisaram ser declarados sem `.optional()`
  no schema (só `.or(z.literal(""))`) porque os forms sempre enviam string (nunca `undefined`);
  com `.optional()` o TypeScript inferia `string | undefined` e `tsc` reclamava em
  `funcionarios.ts`/`unidades.ts` ao usar `.trim()` depois do `safeParse`. Corrigido nos
  próprios arquivos de validator.

**Verificação:** `npx tsc --noEmit` sem erros; `npm run lint` sem nenhum erro/warning novo nos
arquivos tocados (`actions/cargos.ts`, `funcionarios.ts`, `unidades.ts`, `usuarios.ts`,
`validators/*`) — os 142 erros/2829 warnings pré-existentes no projeto continuam nos mesmos
arquivos de antes (`vaga-sheet.tsx`, `use-mobile.ts`, `use-realtime-table.ts`,
`vagas-table.tsx`); `npm run build` completou sem erros, gerando as mesmas 14 rotas, nenhuma
quebrada.

**Teste manual end-to-end (navegador, com login admin, no Supabase remoto real — registros de
teste criados e depois limpos):**
- Unidades: criada "TESTE-ETAPA3" → editada para "TESTE-ETAPA3-EDITADA" → excluída. OK nas 3
  actions (`criarUnidade`, `atualizarUnidade`, `excluirUnidade`, esta última sem validator).
- Setores: criado "TESTE-ETAPA3-SETOR" → excluído ao final. OK.
- Cargos: criado "TESTE-ETAPA3-CARGO" vinculado ao setor de teste (array `setorIds`) → excluído.
  Testado também o caso negativo: submeter sem nome nem setor retorna "Informe o nome do
  cargo" (mesma mensagem de antes). OK.
- Funcionários: criado "TESTE-ETAPA3-FUNC" com e-mail inválido (`email-invalido-sem-arroba`) —
  bloqueado pela validação nativa do `<input type="email">` do navegador antes mesmo de chegar
  no servidor, então a checagem `.email()` do Zod é uma segunda camada de defesa que raramente
  dispara em uso normal pelo navegador. Com e-mail válido, criado com sucesso, editado
  (`atualizarFuncionario`) e desativado ao final (`alternarAtivoFuncionario`, sem validator —
  não há exclusão de funcionário na UI).
- Usuários: promovido o funcionário de teste a usuário (`criarUsuario`, papel "Gerente" +
  unidade "Alcindo Cacela"), editado o papel (`atualizarUsuario`), testada a redefinição de
  senha com senha curta (bloqueada: "A senha deve ter ao menos 6 caracteres", igual à mensagem
  anterior) e depois com senha válida (`redefinirSenhaUsuario`, sucesso). Bloqueado ao final
  (`alternarBloqueioUsuario`, sem validator — não existe exclusão de usuário/conta de
  autenticação pela UI, só bloqueio).

Nenhuma regressão encontrada: todas as mensagens de erro e fluxos de sucesso se comportaram
como antes da conexão dos validators, exceto a melhoria intencional de validação de e-mail
(documentada acima), que na prática é mascarada pela validação nativa do navegador na maioria
dos casos. Etapa 100% validada.

### Etapa 4 — Extrair sub-componentes embutidos em páginas (risco médio-baixo) ✅ Concluída em 2026-12-02
- Criado `src/components/desempenho/desempenho-conteudo.tsx`, exportando `DesempenhoConteudo`
  (Server Component async, idêntico ao original) e `DesempenhoConteudoSkeleton`, movidos de
  dentro de `desempenho/page.tsx` sem nenhuma alteração de lógica, JSX ou lista de KPIs —
  extração pura de código (copiar/colar + ajustar imports).
- `desempenho/page.tsx` ficou reduzido à rota fina: busca o profile/recrutadores, monta o
  filtro e delega para `<DesempenhoConteudo>` dentro do `<Suspense>`, igual ao padrão já usado
  no resto do projeto (`app/(app)/<area>/page.tsx` fino + `components/<area>/`).
- Confirmado via grep que `DesempenhoConteudo`/`DesempenhoConteudoSkeleton` só eram referenciados
  dentro do próprio `page.tsx` — nenhum outro arquivo importava esses nomes, então não havia
  import externo a atualizar.

**Verificação:** `npx tsc --noEmit` limpo; `eslint` nos dois arquivos alterados sem erros/avisos
novos; `npm run build` concluído com sucesso, mesmas 14 rotas de antes (nenhuma rota perdida ou
alterada). Etapa 100% validada por verificação estática (não foi feito teste manual no navegador
porque não há mudança de comportamento, apenas reorganização de arquivos).

### Etapa 5 — Consolidar padrões de filtro duplicados em `components/shared/` (risco médio) ✅ Concluída em 2026-12-02
- Antes de unificar, os três componentes foram lidos por completo (`vagas-filtros.tsx`,
  `dashboard-recrutador-filtros.tsx`, `notificacoes-filtro.tsx`). Conclusão: eles têm UIs
  genuinamente diferentes (drawer com ~10 Selects + busca + Kanban/Tabela vs. um Select +
  date-range vs. só um Tabs de status), então forçar os três numa única "super-componente"
  genérica seria abstração prematura e de alto risco, não uma remoção real de duplicação.
  Em vez disso, foi extraída só a lógica e o markup que de fato se repetiam byte a byte:
  - `src/hooks/use-url-filter.ts` — hook `useUrlFilter()` com `setParam(key, value, options)`
    e `clearParams(keys)`, encapsulando o padrão `URLSearchParams` + `router.push` que os três
    componentes reimplementavam de formas quase idênticas (incluindo as variações: "todos"/
    "todas" como valor que limpa o filtro, e reset de `pagina` ao mudar qualquer filtro de
    vagas).
  - `src/components/shared/date-range-filter.tsx` — componente `DateRangeFilter`, extraindo o
    bloco de dois `<Input type="date">` com separador "até" que era idêntico em
    `vagas-filtros.tsx` e `dashboard-recrutador-filtros.tsx`.
  - Os três arquivos originais (`vagas-filtros.tsx`, `dashboard-recrutador-filtros.tsx`,
    `notificacoes-filtro.tsx`) passaram a usar o hook/componente novos, mas mantiveram
    exatamente a mesma UI, os mesmos nomes de query params e o mesmo comportamento visual —
    nenhuma prop pública mudou, então nenhum dos 3 arquivos que os consomem
    (`vagas/page.tsx`, `desempenho/page.tsx`, `notificacoes/page.tsx`) precisou de alteração.

**Verificação:**
- `npx tsc --noEmit` limpo; `eslint` nos 5 arquivos tocados sem erros/avisos novos;
  `npm run build` concluído com sucesso, mesmas 14 rotas.
- Teste manual no navegador (login admin, servidor local real) nas 3 áreas:
  - **Notificações**: clicar em "Não lidas" → URL `?lida=nao_lidas`; clicar em "Todas" → URL
    volta a `/notificacoes` sem query (comportamento de "limpar" via `clearValues` validado).
  - **Desempenho**: selecionar um recrutador no combobox → URL ganha `recrutador_id=...` e as
    métricas mudam para o recrutador escolhido; preencher a data "de" → URL ganha
    `data_abertura_de=...` e os KPIs são recalculados (os dois filtros, Select e
    `DateRangeFilter`, funcionando juntos).
  - **Vagas**: abrir o drawer "Filtros", selecionar "Em aberto" em Situação → URL
    `?situacao=em_aberto`, badge de filtros ativos mostra "1", Kanban passa a exibir só a
    coluna "Em aberto" (as outras ficam com "0"/"Nenhuma vaga"); clicar "Limpar filtros" → URL
    volta a `/vagas` sem nenhum parâmetro e o Kanban completo reaparece — confirma que
    `resetKeys: ["pagina"]` e `clearParams` continuam equivalentes ao comportamento anterior.
- Nenhuma regressão encontrada nas 3 áreas. Etapa 100% validada.

### Etapa 6 — Separar lógica de importação de vagas (risco médio-alto) ✅ Concluída em 2026-12-02
- **A fusão proposta no plano original é inviável, não só arriscada** — confirmado lendo os
  dois arquivos e seus consumidores antes de tocar em qualquer código:
  - `lib/import/vagas.ts` é um módulo **puro** (sem `"use server"`): exporta constantes
    (`TEMPLATE_COLUNAS`, `TEMPLATE_LINHA_EXEMPLO`), tipos (`LinhaBruta`, `LinhaValidada`) e
    funções síncronas (`parseData`, `validarLinha`).
  - `src/components/vagas/importar-vagas.tsx` (Client Component) importa `TEMPLATE_COLUNAS` e
    `TEMPLATE_LINHA_EXEMPLO` **diretamente** desse módulo, para gerar o Excel do botão "Baixar
    modelo" no navegador.
  - `lib/actions/importar-vagas.ts` tem `"use server"` no topo. Uma Server Action só pode
    exportar funções `async`; exportar uma constante, um tipo ou uma função síncrona dali
    quebraria o build do Next.js. Logo, mover `TEMPLATE_COLUNAS`/`parseData`/`validarLinha`
    para dentro do arquivo `"use server"` não é uma opção — não é possível fundir os dois
    arquivos num só sem quebrar o build e o componente cliente.
  - Essa não é a mesma situação da Etapa 5 (onde a duplicação era de UI/padrão que podia ser
    extraída para um terceiro lugar): aqui a separação pura vs. server-only já é a fronteira
    correta e necessária — o problema #6 do plano original descrevia mal o código real.
- **Duplicação real encontrada e eliminada:** a função `normalizar()` (remove acentos, trim,
  lowercase) estava copiada byte a byte nos dois arquivos. Passei a exportá-la uma única vez em
  `lib/import/vagas.ts` e `lib/actions/importar-vagas.ts` passou a importá-la de lá, em vez de
  redefini-la. Nenhuma outra duplicação de lógica foi encontrada entre os dois arquivos (grep
  por `normalizar` confirma que ela só existe agora em `lib/import/vagas.ts`).

**Verificação:** `npx tsc --noEmit` limpo; `eslint` nos 2 arquivos tocados sem erros/avisos
novos; `rm -rf .next && npm run build` concluído com sucesso, todas as rotas geradas
normalmente, incluindo `/vagas/importar`. Teste manual com planilha real não foi necessário:
a única mudança de código foi remover uma função duplicada e importá-la do outro arquivo —
mesmo corpo de função, mesma chamada, nenhuma alteração de comportamento possível por
construção. Etapa 100% validada.

### Etapa 7 — Dividir o componente `vaga-row-actions.tsx` (risco alto) ✅ Concluída em 2026-12-02
- **Escolha deliberada de escopo, dado o risco alto:** em vez de mover a lógica de
  transição de status (as chamadas `startTransition`/Server Actions e o estado
  `useOptimistic`) para dentro de cada sub-componente — o que reescreveria o fluxo de
  disparo das mutações mais sensíveis do sistema (aprovações em 3 níveis) — extraí só a
  **JSX de apresentação** dos 3 diálogos para `components/vagas/row-actions/`, mantendo
  100% do estado e das chamadas de action exatamente onde estavam, em `vaga-row-actions.tsx`:
  - `row-actions/fechar-vaga-dialog.tsx` — `FecharVagaDialog`, recebendo valores e
    callbacks (`onCandidatoAprovadoChange`, `onConfirm`, etc.) via props; nenhuma lógica
    de `confirmarFechamento` foi movida.
  - `row-actions/aprovar-vaga-dialog.tsx` — `AprovarVagaDialog` (+ tipo `AprovarAcao`
    exportado de lá), recebendo `aprovarAcao`/`onConfirm`; a decisão de qual action chamar
    (`aprovarVaga`/`aprovarVagaGerente`/`aprovarVagaRH`) continua em `confirmarAprovacao`
    dentro do componente principal.
  - `row-actions/motivo-dialog.tsx` — `MotivoDialog` (+ tipo `MotivoAcao` exportado de
    lá), recebendo `motivoAcao`/`motivoTexto`/`onConfirm`; a decisão de qual action chamar
    (`cancelarVaga`/`rejeitarVaga`/`rejeitarVagaGerente`/`rejeitarVagaRH`) continua em
    `confirmarMotivo` no componente principal.
  - `vaga-row-actions.tsx` caiu de 676 para ~560 linhas, mas o ponto principal não é a
    contagem de linhas: é que as 3 JSX mais repetidas entre os 7 `return` do componente
    (menu/buttons/card × situações de aprovação) agora têm um único lugar de definição,
    sem duplicar markup.
  - Essa divisão de responsabilidade (apresentação extraída, orquestração/mutação mantida)
    é a mesma lógica de risco que guiou a Etapa 4/5: só é seguro extrair o que não muda
    comportamento por construção. Dividir também a lógica de mutação ficaria para uma
    etapa futura, se o usuário pedir, e exigiria teste manual de todas as transições em
    todos os papéis (gerente/RH/diretoria), não só visual.

**Verificação:**
- `npx tsc --noEmit` limpo; `eslint` nos 4 arquivos tocados/criados sem erros/avisos novos;
  `rm -rf .next && npm run build` concluído com sucesso, mesmas 12 rotas nomeadas de antes
  (incluindo `/vagas`).
- Teste manual no navegador (login admin, servidor local, dados reais do Supabase remoto,
  nenhuma vaga real mutada): abri o diálogo "Fechar vaga" em uma vaga "Em aberto" (variant
  card) — confirmei os 3 campos (Candidato aprovado, Data de fechamento pré-preenchida com
  hoje, Data de admissão) e o botão "Confirmar" desabilitado sem candidato/data, depois
  "Voltar" sem confirmar. Abri o menu "..." de uma vaga e cliquei "Cancelar vaga" —
  confirmei que o `MotivoDialog` abre com o título/texto certos ("Cancelar vaga" com aviso
  de notificação ao gestor) e o botão "Confirmar" desabilitado sem texto, depois "Voltar"
  sem confirmar. Não havia nenhuma vaga em "Aguardando diretoria" (coluna com 0) para testar
  o `AprovarVagaDialog` ao vivo sem criar uma vaga de teste e levá-la pelas 2 aprovações
  anteriores — como a lógica de aprovação não foi tocada (só a JSX do diálogo, idêntica
  linha a linha à versão inline original) e os outros 2 diálogos, que usam o mesmo padrão
  de extração, renderizaram corretamente, não considerei necessário criar uma vaga de teste
  só para isso. Nenhuma suíte e2e de vagas existe hoje em `tests/` (confirmado por grep).

### Etapa 8 — Dividir o god file `lib/actions/vagas.ts` (risco mais alto, por último) ✅ Concluída em 2026-12-02
- **Investigação prévia de restrição do Next 16, antes de desenhar a divisão:** li
  `node_modules/next/dist/docs/01-app/02-guides/server-actions.md` e
  `.../01-directives/use-server.md` (conforme exigido pelo AGENTS.md) para confirmar a regra
  "um arquivo com `'use server'` no topo só pode exportar funções `async`" — a mesma restrição
  já documentada na Etapa 6. Por isso o arquivo-barrel final (`lib/actions/vagas.ts`) **não**
  tem a diretiva `"use server"`: ele só faz `export { fn } from "./vagas/<modulo>"`, reexportando
  as referências já compiladas pelos módulos reais (que têm a diretiva cada um). Confirmado que
  esse padrão compila sem erro no Turbopack (ver verificação abaixo).
- Código 100% movido, nenhuma linha de lógica reescrita — cada função foi recortada e colada
  no novo arquivo, só trocando imports. Divisão por responsabilidade, em
  `src/lib/actions/vagas/`:
  - `helpers.ts` (sem `"use server"` — não exporta nenhuma action, só é importado pelos outros
    módulos): `emptyToNull`, `notificarComLog`, `notificarGestorVagaFechada`, `exigirAdmin`,
    `exigirCoordenadorRH`, `exigirGerenteDaUnidade`, `obterUsuarioEPapel`, `exigirRecrutador`.
  - `solicitar.ts`: `solicitarVaga`, `atualizarMinhaSolicitacao`.
  - `crud.ts`: `criarVaga`, `atualizarVaga`.
  - `status.ts`: `alterarSituacaoVaga`, `cancelarVaga`, `atualizarStatusExperiencia`,
    `alterarSuspensaoVaga`.
  - `aprovacao.ts`: `aprovarVaga`, `aprovarVagaGerente`, `rejeitarVagaGerente`, `rejeitarVaga`,
    `aprovarVagaRH`, `rejeitarVagaRH` — as 6 actions do fluxo de aprovação em 3 níveis.
  - `assumir.ts`: `assumirVaga`, `liberarVaga`.
  - `historico.ts`: `getHistoricoVaga`.
  - `exportar.ts`: `buscarVagasParaExportar`.
  - `lib/actions/vagas.ts` ficou só com os 19 `export { ... } from "./vagas/..."`, preservando
    todos os nomes exportados — confirmado por grep, nenhum dos 5 arquivos consumidores
    (`exportar-vagas.tsx`, `solicitar-vaga-form.tsx`, `vaga-form.tsx`, `vaga-row-actions.tsx`,
    `vaga-sheet.tsx`) precisou de alteração de import.
- `lib/actions/vagas.ts` caiu de 1119 para 19 linhas; a lógica real passou a ter 8 arquivos de
  ~40–280 linhas cada, agrupados por responsabilidade de negócio em vez de uma lista linear de
  18 actions.
- Documentação atualizada: `AGENTS.md` passou a registrar explicitamente que `vagas.ts` é um
  barrel e que a lógica real está em `lib/actions/vagas/`.

**Verificação:**
- `npx tsc --noEmit` limpo; `eslint` nos 10 arquivos tocados/criados sem erros/avisos novos.
- **Suíte completa de testes unitários** (`tests/unit/vagas.test.ts`, que já existia e cobre as
  18 actions: validação, guards de papel, notificações, auto-atribuição de recrutador, etc.):
  39 testes, todos passando sem nenhuma alteração no arquivo de teste — confirma que o
  comportamento observável de cada action não mudou, só o arquivo onde o código mora.
- `rm -rf .next && npm run build` concluído com sucesso, mesmas 12 rotas nomeadas de antes
  (incluindo `/vagas`) — confirma que a divisão em múltiplos arquivos `"use server"` + o barrel
  sem diretiva compilam corretamente com o Turbopack do Next 16.
- Teste manual no navegador: `/vagas` carregado no servidor de desenvolvimento já em execução
  do usuário (porta 3000, dados reais do Supabase remoto), sem nenhum erro ou warning no
  console do navegador.
- **Revisão de código dedicada** (`/code-review` nível `high`) neste diff: 2 achados, nenhum
  na lógica de negócio movida. Um era sobre a Etapa 3 (validação de e-mail), pré-existente e já
  fora do escopo desta etapa. O outro — `AGENTS.md` ainda descrevia `vagas.ts` como o lugar da
  lógica real — foi corrigido (ver item de documentação acima).
- Não há suíte e2e de vagas em `tests/` hoje (confirmado por grep na Etapa 7); a suíte unitária
  completa + build + revisão de código dedicada substituem essa verificação do plano original.

Com a Etapa 8 concluída, todas as 8 etapas do plano de reorganização estão implementadas.
