import { beforeEach, describe, expect, it, vi } from "vitest";
import { createSupabaseMock } from "./mocks/supabase";

const serverMock = vi.hoisted(() => ({ createClient: vi.fn() }));
const adminMock = vi.hoisted(() => ({ createAdminClient: vi.fn() }));
const pushMock = vi.hoisted(() => ({
  enviarPush: vi.fn().mockResolvedValue(undefined),
  enviarPushPorPapel: vi.fn().mockResolvedValue(undefined),
}));
const cacheMock = vi.hoisted(() => ({ revalidatePath: vi.fn() }));
const serverFnsMock = vi.hoisted(() => {
  const pending: Promise<unknown>[] = [];
  return {
    after: vi.fn((cb: () => unknown) => {
      pending.push(Promise.resolve().then(cb));
    }),
    __pending: pending,
  };
});

vi.mock("@/lib/supabase/server", () => serverMock);
vi.mock("@/lib/supabase/admin", () => adminMock);
vi.mock("@/lib/push", () => pushMock);
vi.mock("next/cache", () => cacheMock);
vi.mock("next/server", () => serverFnsMock);

// `after()` (next/server) adia o callback para depois da resposta; nos testes,
// aguardamos explicitamente essas promessas para poder checar as notificações.
async function flushAfter() {
  await Promise.all(serverFnsMock.__pending);
  serverFnsMock.__pending.length = 0;
}

import {
  solicitarVaga,
  atualizarMinhaSolicitacao,
  criarVaga,
  atualizarVaga,
  alterarSituacaoVaga,
  aprovarVaga,
  rejeitarVaga,
  aprovarVagaGerente,
  rejeitarVagaGerente,
  aprovarVagaRH,
  rejeitarVagaRH,
  cancelarVaga,
  atualizarStatusExperiencia,
  assumirVaga,
  liberarVaga,
  alterarSuspensaoVaga,
} from "@/lib/actions/vagas";

const CARGO_ID = "11111111-1111-4111-8111-111111111111";
const SETOR_ID = "22222222-2222-4222-9222-222222222222";
const UNIDADE_ID = "33333333-3333-4333-8333-333333333333";

function valoresVagaForm(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    unidade_id: UNIDADE_ID,
    cargo_id: CARGO_ID,
    setor_id: SETOR_ID,
    horario_trabalho_id: "",
    gestor_id: "",
    motivo: "substituicao" as const,
    colaborador_substituido: "Colaborador Teste",
    justificativa: "",
    data_abertura: "2026-01-01",
    sla_dias: 20,
    numero_senior: "",
    candidato_aprovado: "",
    data_fechamento: "",
    data_admissao: "",
    observacoes: "",
    ...overrides,
  };
}

function valoresSolicitacao(motivo: "substituicao" | "aumento_de_quadro") {
  return {
    cargo_id: CARGO_ID,
    setor_id: SETOR_ID,
    motivo,
    colaborador_substituido: motivo === "substituicao" ? "Colaborador Teste" : "",
    horario_trabalho_id: "",
    justificativa: "",
  };
}

describe("solicitarVaga", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rejeita dados inválidos sem chamar o banco", async () => {
    serverMock.createClient.mockResolvedValue(createSupabaseMock().supabase);

    const result = await solicitarVaga({
      ...valoresSolicitacao("substituicao"),
      cargo_id: "não-é-uuid",
    });

    expect(result.error).toBeTruthy();
  });

  it("recusa quando a conta não está vinculada a um colaborador", async () => {
    const mock = createSupabaseMock();
    serverMock.createClient.mockResolvedValue(mock.supabase);
    mock.queueResult({ data: { colaborador_id: null } }); // profiles

    const result = await solicitarVaga(valoresSolicitacao("substituicao"));

    expect(result.error).toMatch(/não está vinculada/i);
  });

  it("motivo 'aumento_de_quadro' nasce pendente_gerente e notifica o(s) gerente(s) da unidade", async () => {
    const mock = createSupabaseMock();
    serverMock.createClient.mockResolvedValue(mock.supabase);
    adminMock.createAdminClient.mockReturnValue(mock.supabase);
    mock.queueResult({ data: { colaborador_id: "func-1" } }); // profiles
    mock.queueResult({ data: { unidade_id: "unidade-1" } }); // colaboradores
    mock.queueResult({ data: [] }); // profile_unidades (unidadesPermitidas)
    mock.queueResult({ data: { id: "vaga-1", numero: 42, cargos: { nome: "Analista" } } }); // insert .select().single()
    mock.queueResult({ data: [{ profiles: { id: "gerente-1", papel: "gerente" } }] }); // profile_unidades (gerentes)

    const result = await solicitarVaga(valoresSolicitacao("aumento_de_quadro"));
    await flushAfter();

    expect(result.error).toBeNull();
    expect(mock.inserts[0].payload).toMatchObject({ situacao: "pendente_gerente" });
    expect(mock.rpc).toHaveBeenCalledWith(
      "fn_criar_notificacao",
      expect.objectContaining({ p_destinatario_id: "gerente-1", p_tipo: "vaga_pendente_gerente" })
    );
  });

  it("motivo 'substituicao' nasce pendente_gerente e notifica o(s) gerente(s) da unidade", async () => {
    const mock = createSupabaseMock();
    serverMock.createClient.mockResolvedValue(mock.supabase);
    adminMock.createAdminClient.mockReturnValue(mock.supabase);
    mock.queueResult({ data: { colaborador_id: "func-1" } });
    mock.queueResult({ data: { unidade_id: "unidade-1" } });
    mock.queueResult({ data: [] }); // profile_unidades (unidadesPermitidas)
    mock.queueResult({ data: { id: "vaga-2", numero: 43, cargos: { nome: "Almoxarife" } } });
    mock.queueResult({ data: [{ profiles: { id: "gerente-1", papel: "gerente" } }] });

    const result = await solicitarVaga(valoresSolicitacao("substituicao"));
    await flushAfter();

    expect(result.error).toBeNull();
    expect(mock.inserts[0].payload).toMatchObject({ situacao: "pendente_gerente" });
    expect(mock.rpc).toHaveBeenCalledWith(
      "fn_criar_notificacao",
      expect.objectContaining({ p_destinatario_id: "gerente-1", p_tipo: "vaga_pendente_gerente" })
    );
  });
});

describe("alterarSituacaoVaga", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("exige data de admissão e candidato aprovado para fechar, sem tocar no banco", async () => {
    const mock = createSupabaseMock();
    serverMock.createClient.mockResolvedValue(mock.supabase);

    const result = await alterarSituacaoVaga("vaga-1", "fechado", {});

    expect(result.error).toMatch(/data de admissão/i);
    expect(mock.supabase.from).not.toHaveBeenCalled();
  });

  it("fecha com sucesso quando admissão e candidato são informados", async () => {
    const mock = createSupabaseMock();
    serverMock.createClient.mockResolvedValue(mock.supabase);
    mock.queueResult({ data: { situacao: "em_aberto", gestor_id: null, numero: 1, cargos: null } }); // vagaAnterior
    mock.queueResult({ data: { papel: "admin" } }); // obterUsuarioEPapel: profiles
    mock.queueResult({ error: null }); // update

    const result = await alterarSituacaoVaga("vaga-1", "fechado", {
      data_admissao: "2026-01-10",
      candidato_aprovado: "Maria",
    });

    expect(result.error).toBeNull();
    expect(mock.updates[0].payload).toMatchObject({
      situacao: "fechado",
      candidato_aprovado: "Maria",
    });
  });

  it("recrutador que fecha vaga em_aberto sem tê-la assumido é auto-atribuído como recrutador", async () => {
    const mock = createSupabaseMock();
    serverMock.createClient.mockResolvedValue(mock.supabase);
    mock.queueResult({
      data: { situacao: "em_aberto", gestor_id: null, numero: 1, recrutador_id: null, cargos: null },
    }); // vagaAnterior
    mock.queueResult({ data: { papel: "recrutador", colaborador_id: "colab-1" } }); // obterUsuarioEPapel: profiles
    mock.queueResult({ error: null }); // update

    const result = await alterarSituacaoVaga("vaga-1", "fechado", {
      data_admissao: "2026-01-10",
      candidato_aprovado: "Maria",
    });

    expect(result.error).toBeNull();
    expect(mock.updates[0].payload).toMatchObject({
      situacao: "fechado",
      recrutador_id: "colab-1",
    });
  });

  it("não sobrescreve o recrutador quando a vaga já foi assumida por outro", async () => {
    const mock = createSupabaseMock();
    serverMock.createClient.mockResolvedValue(mock.supabase);
    mock.queueResult({
      data: {
        situacao: "em_aberto",
        gestor_id: null,
        numero: 1,
        recrutador_id: "outro-recrutador",
        cargos: null,
      },
    }); // vagaAnterior
    mock.queueResult({ data: { papel: "recrutador", colaborador_id: "colab-1" } }); // obterUsuarioEPapel: profiles
    mock.queueResult({ error: null }); // update

    const result = await alterarSituacaoVaga("vaga-1", "fechado", {
      data_admissao: "2026-01-10",
      candidato_aprovado: "Maria",
    });

    expect(result.error).toBeNull();
    expect(mock.updates[0].payload).not.toHaveProperty("recrutador_id");
  });
});

describe("aprovarVaga", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("recusa quando o usuário não é admin/diretoria", async () => {
    const mock = createSupabaseMock();
    serverMock.createClient.mockResolvedValue(mock.supabase);
    mock.queueResult({ data: { papel: "recrutador" } });

    const result = await aprovarVaga("vaga-1");

    expect(result.error).toMatch(/sem permissão/i);
  });
});

describe("aprovarVagaGerente", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("substituição aprovada pelo gerente vai para aguardando_rh e notifica coordenador_rh", async () => {
    const mock = createSupabaseMock();
    serverMock.createClient.mockResolvedValue(mock.supabase);
    mock.queueResult({
      data: { unidade_id: "unidade-1", gestor_id: "func-1", numero: 10, motivo: "substituicao", cargos: { nome: "Caixa" } },
    }); // select vaga
    mock.queueResult({ data: { papel: "gerente" } }); // exigirGerenteDaUnidade: profiles
    mock.queueResult({ data: { profile_id: "user-1" } }); // exigirGerenteDaUnidade: profile_unidades
    mock.queueResult({ error: null }); // update

    const result = await aprovarVagaGerente("vaga-1");
    await flushAfter();

    expect(result.error).toBeNull();
    expect(mock.updates[0].payload).toMatchObject({ situacao: "aguardando_rh" });
    expect(mock.rpc).toHaveBeenCalledWith(
      "fn_notificar_por_papel",
      expect.objectContaining({ p_papel: "coordenador_rh", p_tipo: "vaga_pendente_rh" })
    );
  });

  it("aumento de quadro aprovado pelo gerente vai para aguardando_diretoria e notifica admin/diretoria", async () => {
    const mock = createSupabaseMock();
    serverMock.createClient.mockResolvedValue(mock.supabase);
    mock.queueResult({
      data: { unidade_id: "unidade-1", gestor_id: "func-1", numero: 11, motivo: "aumento_de_quadro", cargos: { nome: "Analista" } },
    }); // select vaga
    mock.queueResult({ data: { papel: "gerente" } }); // exigirGerenteDaUnidade: profiles
    mock.queueResult({ data: { profile_id: "user-1" } }); // exigirGerenteDaUnidade: profile_unidades
    mock.queueResult({ error: null }); // update

    const result = await aprovarVagaGerente("vaga-2");
    await flushAfter();

    expect(result.error).toBeNull();
    expect(mock.updates[0].payload).toMatchObject({ situacao: "aguardando_diretoria" });
    expect(mock.rpc).toHaveBeenCalledWith(
      "fn_notificar_por_papel",
      expect.objectContaining({ p_papel: "diretoria", p_tipo: "vaga_pendente_aprovacao" })
    );
  });
});

describe("rejeitarVagaGerente", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("recusa quando o usuário não é gerente", async () => {
    const mock = createSupabaseMock();
    serverMock.createClient.mockResolvedValue(mock.supabase);
    mock.queueResult({
      data: { unidade_id: "unidade-1", observacoes: null, gestor_id: "func-1", numero: 20, cargos: { nome: "Caixa" } },
    }); // select vaga
    mock.queueResult({ data: { papel: "gestor" } }); // exigirGerenteDaUnidade: profiles

    const result = await rejeitarVagaGerente("vaga-1", "sem orçamento");

    expect(result.error).toMatch(/sem permissão/i);
  });

  it("recusa quando o usuário é gerente, mas não desta unidade", async () => {
    const mock = createSupabaseMock();
    serverMock.createClient.mockResolvedValue(mock.supabase);
    mock.queueResult({
      data: { unidade_id: "unidade-1", observacoes: null, gestor_id: "func-1", numero: 21, cargos: { nome: "Caixa" } },
    }); // select vaga
    mock.queueResult({ data: { papel: "gerente" } }); // exigirGerenteDaUnidade: profiles
    mock.queueResult({ data: null }); // exigirGerenteDaUnidade: profile_unidades (sem vínculo)

    const result = await rejeitarVagaGerente("vaga-1", "sem orçamento");

    expect(result.error).toMatch(/não é gerente desta unidade/i);
  });

  it("concatena o motivo às observações e notifica o gestor via client admin", async () => {
    const mock = createSupabaseMock();
    serverMock.createClient.mockResolvedValue(mock.supabase);
    mock.queueResult({
      data: {
        unidade_id: "unidade-1",
        observacoes: "obs antiga",
        gestor_id: "func-1",
        numero: 22,
        cargos: { nome: "Vendedor" },
      },
    }); // select vaga
    mock.queueResult({ data: { papel: "gerente" } }); // exigirGerenteDaUnidade: profiles
    mock.queueResult({ data: { profile_id: "user-1" } }); // exigirGerenteDaUnidade: profile_unidades
    mock.queueResult({ error: null }); // update

    const adminClientMock = createSupabaseMock();
    adminMock.createAdminClient.mockReturnValue(adminClientMock.supabase);
    adminClientMock.queueResult({ data: { id: "profile-gestor-9" } }); // profiles do gestor via admin

    const result = await rejeitarVagaGerente("vaga-1", "  vaga fora do orçamento  ");
    await flushAfter();

    expect(result.error).toBeNull();
    expect(mock.updates[0].payload).toMatchObject({
      situacao: "rejeitado",
      observacoes: "obs antiga\nRejeitado pelo gerente da unidade: vaga fora do orçamento",
    });
    expect(mock.rpc).toHaveBeenCalledWith(
      "fn_criar_notificacao",
      expect.objectContaining({ p_destinatario_id: "profile-gestor-9", p_tipo: "vaga_rejeitada_gerente" })
    );
    expect(pushMock.enviarPush).toHaveBeenCalledWith(
      "profile-gestor-9",
      expect.objectContaining({ titulo: "Solicitação de vaga rejeitada pelo gerente" })
    );
  });

  it("não quebra quando a vaga não tem gestor_id (não notifica ninguém)", async () => {
    const mock = createSupabaseMock();
    serverMock.createClient.mockResolvedValue(mock.supabase);
    mock.queueResult({
      data: { unidade_id: "unidade-1", observacoes: null, gestor_id: null, numero: 23, cargos: null },
    }); // select vaga
    mock.queueResult({ data: { papel: "gerente" } }); // exigirGerenteDaUnidade: profiles
    mock.queueResult({ data: { profile_id: "user-1" } }); // exigirGerenteDaUnidade: profile_unidades
    mock.queueResult({ error: null }); // update

    const result = await rejeitarVagaGerente("vaga-1", "sem necessidade");

    expect(result.error).toBeNull();
    expect(adminMock.createAdminClient).not.toHaveBeenCalled();
  });
});

describe("aprovarVagaRH", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("recusa quando o usuário não é coordenador_rh", async () => {
    const mock = createSupabaseMock();
    serverMock.createClient.mockResolvedValue(mock.supabase);
    mock.queueResult({ data: { papel: "recrutador" } });

    const result = await aprovarVagaRH("vaga-1");

    expect(result.error).toMatch(/sem permissão/i);
  });

  it("aprova vaga aguardando_rh, abre para recrutamento e notifica o gestor", async () => {
    const mock = createSupabaseMock();
    serverMock.createClient.mockResolvedValue(mock.supabase);
    adminMock.createAdminClient.mockReturnValue(mock.supabase);
    mock.queueResult({ data: { papel: "coordenador_rh" } }); // exigirCoordenadorRH
    mock.queueResult({ data: { gestor_id: "func-1", numero: 12, cargos: { nome: "Caixa" } } }); // select vaga
    mock.queueResult({ error: null }); // update
    mock.queueResult({ data: { id: "gestor-profile-1" } }); // admin: profiles do gestor

    const result = await aprovarVagaRH("vaga-1");
    await flushAfter();

    expect(result.error).toBeNull();
    expect(mock.updates[0].payload).toMatchObject({ situacao: "em_aberto" });
    expect(mock.rpc).toHaveBeenCalledWith(
      "fn_criar_notificacao",
      expect.objectContaining({ p_destinatario_id: "gestor-profile-1", p_tipo: "vaga_aprovada_rh" })
    );
  });
});

describe("rejeitarVagaRH", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rejeita vaga aguardando_rh e notifica o gestor", async () => {
    const mock = createSupabaseMock();
    serverMock.createClient.mockResolvedValue(mock.supabase);
    adminMock.createAdminClient.mockReturnValue(mock.supabase);
    mock.queueResult({ data: { papel: "coordenador_rh" } }); // exigirCoordenadorRH
    mock.queueResult({
      data: { observacoes: null, gestor_id: "func-1", numero: 13, cargos: { nome: "Caixa" } },
    }); // select vaga
    mock.queueResult({ error: null }); // update
    mock.queueResult({ data: { id: "gestor-profile-1" } }); // admin: profiles do gestor

    const result = await rejeitarVagaRH("vaga-1", "perfil incompleto");
    await flushAfter();

    expect(result.error).toBeNull();
    expect(mock.updates[0].payload).toMatchObject({ situacao: "rejeitado" });
    expect(mock.rpc).toHaveBeenCalledWith(
      "fn_criar_notificacao",
      expect.objectContaining({ p_destinatario_id: "gestor-profile-1", p_tipo: "vaga_rejeitada_rh" })
    );
  });
});

describe("assumirVaga / liberarVaga", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("assumirVaga recusa quem não é recrutador", async () => {
    const mock = createSupabaseMock();
    serverMock.createClient.mockResolvedValue(mock.supabase);
    mock.queueResult({ data: { papel: "gestor" } });

    const result = await assumirVaga("vaga-1");

    expect(result.error).toMatch(/sem permissão/i);
  });

  it("assumirVaga informa quando outro recrutador já assumiu (corrida)", async () => {
    const mock = createSupabaseMock();
    serverMock.createClient.mockResolvedValue(mock.supabase);
    mock.queueResult({ data: { papel: "recrutador", colaborador_id: "colab-1" } }); // exigirRecrutador
    mock.queueResult({ data: null }); // update().eq().is().select().maybeSingle() -> ninguém elegível

    const result = await assumirVaga("vaga-1");

    expect(result.error).toMatch(/já foi assumida/i);
  });

  it("liberarVaga recusa quem não é o recrutador responsável", async () => {
    const mock = createSupabaseMock();
    serverMock.createClient.mockResolvedValue(mock.supabase);
    mock.queueResult({ data: { papel: "recrutador", colaborador_id: "colab-1" } }); // exigirRecrutador
    mock.queueResult({ data: null }); // update().eq(id).eq(recrutador_id=user).maybeSingle() -> não bateu

    const result = await liberarVaga("vaga-1");

    expect(result.error).toMatch(/não pode liberar/i);
  });
});

describe("alterarSuspensaoVaga", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("ao reativar (suspensa=false), limpa o motivo_suspensao", async () => {
    const mock = createSupabaseMock();
    serverMock.createClient.mockResolvedValue(mock.supabase);
    mock.queueResult({ error: null });

    const result = await alterarSuspensaoVaga("vaga-1", false, "ignorado ao reativar");

    expect(result.error).toBeNull();
    expect(mock.updates[0].payload).toEqual({ suspensa: false, motivo_suspensao: null });
  });

  it("ao suspender, grava o motivo informado", async () => {
    const mock = createSupabaseMock();
    serverMock.createClient.mockResolvedValue(mock.supabase);
    mock.queueResult({ error: null });

    const result = await alterarSuspensaoVaga("vaga-1", true, "aguardando orçamento");

    expect(result.error).toBeNull();
    expect(mock.updates[0].payload).toEqual({
      suspensa: true,
      motivo_suspensao: "aguardando orçamento",
    });
  });

  it("recrutador que suspende vaga em_aberto sem tê-la assumido é auto-atribuído como recrutador", async () => {
    const mock = createSupabaseMock();
    serverMock.createClient.mockResolvedValue(mock.supabase);
    mock.queueResult({ data: { situacao: "em_aberto", recrutador_id: null } }); // vagaAtual
    mock.queueResult({ data: { papel: "recrutador", colaborador_id: "colab-1" } }); // obterUsuarioEPapel: profiles
    mock.queueResult({ error: null }); // update

    const result = await alterarSuspensaoVaga("vaga-1", true, "aguardando orçamento");

    expect(result.error).toBeNull();
    expect(mock.updates[0].payload).toMatchObject({ suspensa: true, recrutador_id: "colab-1" });
  });

  it("não sobrescreve o recrutador já assumido ao suspender", async () => {
    const mock = createSupabaseMock();
    serverMock.createClient.mockResolvedValue(mock.supabase);
    mock.queueResult({ data: { situacao: "em_aberto", recrutador_id: "outro-recrutador" } }); // vagaAtual
    mock.queueResult({ data: { papel: "recrutador", colaborador_id: "colab-1" } }); // obterUsuarioEPapel: profiles
    mock.queueResult({ error: null }); // update

    const result = await alterarSuspensaoVaga("vaga-1", true, "aguardando orçamento");

    expect(result.error).toBeNull();
    expect(mock.updates[0].payload).not.toHaveProperty("recrutador_id");
  });
});

describe("criarVaga", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("nasce sempre em_aberto, independente do motivo, e grava o recrutador autenticado", async () => {
    const mock = createSupabaseMock();
    serverMock.createClient.mockResolvedValue(mock.supabase);
    mock.queueResult({ data: { papel: "recrutador", colaborador_id: "colab-1" } }); // obterUsuarioEPapel: profiles
    mock.queueResult({ error: null }); // insert direto (sem select)

    const result = await criarVaga(valoresVagaForm({ motivo: "aumento_de_quadro" }));

    expect(result.error).toBeNull();
    expect(mock.inserts[0].payload).toMatchObject({
      situacao: "em_aberto",
      recrutador_id: "colab-1",
    });
  });

  it("rejeita dados inválidos sem tocar no banco", async () => {
    const mock = createSupabaseMock();
    serverMock.createClient.mockResolvedValue(mock.supabase);

    const result = await criarVaga(valoresVagaForm({ unidade_id: "não-é-uuid" }));

    expect(result.error).toBeTruthy();
    expect(mock.supabase.from).not.toHaveBeenCalled();
  });
});

describe("atualizarVaga", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("atualiza sem fechar e não notifica ninguém", async () => {
    const mock = createSupabaseMock();
    serverMock.createClient.mockResolvedValue(mock.supabase);
    mock.queueResult({ data: { situacao: "em_aberto", gestor_id: "func-1", numero: 1, cargos: null } }); // vagaAnterior
    mock.queueResult({ data: { papel: "admin" } }); // obterUsuarioEPapel: profiles
    mock.queueResult({ data: { id: "vaga-1" }, error: null }); // update

    const result = await atualizarVaga("vaga-1", valoresVagaForm());

    expect(result.error).toBeNull();
    expect(mock.updates[0].payload).not.toHaveProperty("situacao");
    expect(adminMock.createAdminClient).not.toHaveBeenCalled();
  });

  it("recrutador que edita vaga em_aberto sem tê-la assumido é auto-atribuído como recrutador", async () => {
    const mock = createSupabaseMock();
    serverMock.createClient.mockResolvedValue(mock.supabase);
    mock.queueResult({
      data: { situacao: "em_aberto", gestor_id: "func-1", numero: 1, recrutador_id: null, cargos: null },
    }); // vagaAnterior
    mock.queueResult({ data: { papel: "recrutador", colaborador_id: "colab-1" } }); // obterUsuarioEPapel: profiles
    mock.queueResult({ data: { id: "vaga-1" }, error: null }); // update

    const result = await atualizarVaga("vaga-1", valoresVagaForm());

    expect(result.error).toBeNull();
    expect(mock.updates[0].payload).toMatchObject({ recrutador_id: "colab-1" });
  });

  it("não sobrescreve o recrutador já assumido ao editar a vaga", async () => {
    const mock = createSupabaseMock();
    serverMock.createClient.mockResolvedValue(mock.supabase);
    mock.queueResult({
      data: {
        situacao: "em_aberto",
        gestor_id: "func-1",
        numero: 1,
        recrutador_id: "outro-recrutador",
        cargos: null,
      },
    }); // vagaAnterior
    mock.queueResult({ data: { papel: "recrutador", colaborador_id: "colab-1" } }); // obterUsuarioEPapel: profiles
    mock.queueResult({ data: { id: "vaga-1" }, error: null }); // update

    const result = await atualizarVaga("vaga-1", valoresVagaForm());

    expect(result.error).toBeNull();
    expect(mock.updates[0].payload).not.toHaveProperty("recrutador_id");
  });

  it("ao fechar com admissão e candidato, notifica o gestor via client admin", async () => {
    const mock = createSupabaseMock();
    serverMock.createClient.mockResolvedValue(mock.supabase);
    mock.queueResult({
      data: { situacao: "em_aberto", gestor_id: "func-1", numero: 7, cargos: { nome: "Caixa" } },
    }); // vagaAnterior
    mock.queueResult({ data: { papel: "admin" } }); // obterUsuarioEPapel: profiles
    mock.queueResult({ data: { id: "vaga-1" }, error: null }); // update

    const adminClientMock = createSupabaseMock();
    adminMock.createAdminClient.mockReturnValue(adminClientMock.supabase);
    adminClientMock.queueResult({ data: { id: "profile-gestor-1" } }); // profiles via admin

    const result = await atualizarVaga(
      "vaga-1",
      valoresVagaForm({
        data_fechamento: "2026-02-01",
        data_admissao: "2026-02-01",
        candidato_aprovado: "João",
      })
    );

    expect(result.error).toBeNull();
    expect(mock.updates[0].payload).toMatchObject({ situacao: "fechado" });
    expect(mock.rpc).toHaveBeenCalledWith(
      "fn_criar_notificacao",
      expect.objectContaining({ p_destinatario_id: "profile-gestor-1", p_tipo: "vaga_fechada" })
    );
    expect(pushMock.enviarPush).toHaveBeenCalledWith(
      "profile-gestor-1",
      expect.objectContaining({ titulo: "Vaga fechada com sucesso" })
    );
  });

  it("rejeita dados inválidos sem tocar no banco", async () => {
    const mock = createSupabaseMock();
    serverMock.createClient.mockResolvedValue(mock.supabase);

    const result = await atualizarVaga("vaga-1", valoresVagaForm({ sla_dias: 0 }));

    expect(result.error).toBeTruthy();
    expect(mock.supabase.from).not.toHaveBeenCalled();
  });
});

describe("atualizarMinhaSolicitacao", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("atualiza com sucesso enquanto ainda não foi tratada pelo RH", async () => {
    const mock = createSupabaseMock();
    serverMock.createClient.mockResolvedValue(mock.supabase);
    mock.queueResult({ data: { unidade_id: UNIDADE_ID, numero: 1, situacao: "em_aberto" } }); // vagaAnterior
    mock.queueResult({ data: { id: "vaga-1", numero: 1, cargos: { nome: "Cargo Teste" } } }); // atualizada

    const result = await atualizarMinhaSolicitacao("vaga-1", valoresSolicitacao("substituicao"));

    expect(result.error).toBeNull();
  });

  it("recusa quando o RH já começou a tratar a solicitação (nenhuma linha afetada)", async () => {
    const mock = createSupabaseMock();
    serverMock.createClient.mockResolvedValue(mock.supabase);
    mock.queueResult({ data: null });

    const result = await atualizarMinhaSolicitacao("vaga-1", valoresSolicitacao("substituicao"));

    expect(result.error).toMatch(/já está sendo tratada/i);
  });
});

describe("rejeitarVaga", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("recusa quando o usuário não é admin/diretoria", async () => {
    const mock = createSupabaseMock();
    serverMock.createClient.mockResolvedValue(mock.supabase);
    mock.queueResult({ data: { papel: "gestor" } });

    const result = await rejeitarVaga("vaga-1", "orçamento cancelado");

    expect(result.error).toMatch(/sem permissão/i);
  });

  it("concatena o motivo às observações e notifica o gestor", async () => {
    const mock = createSupabaseMock();
    serverMock.createClient.mockResolvedValue(mock.supabase);
    mock.queueResult({ data: { papel: "admin" } }); // exigirAdmin
    mock.queueResult({
      data: {
        observacoes: "obs antiga",
        gestor_id: "func-1",
        numero: 9,
        cargos: { nome: "Vendedor" },
      },
    }); // busca da vaga
    mock.queueResult({ error: null }); // update
    mock.queueResult({ data: { id: "profile-gestor-2" } }); // profiles (mesmo client, não admin)

    const result = await rejeitarVaga("vaga-1", "  orçamento cancelado  ");
    await flushAfter();

    expect(result.error).toBeNull();
    expect(mock.updates[0].payload).toMatchObject({
      situacao: "rejeitado",
      observacoes: "obs antiga\nRejeitado pela diretoria: orçamento cancelado",
    });
    expect(mock.rpc).toHaveBeenCalledWith(
      "fn_criar_notificacao",
      expect.objectContaining({ p_destinatario_id: "profile-gestor-2", p_tipo: "vaga_rejeitada" })
    );
  });
});

describe("cancelarVaga", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("concatena o motivo às observações e notifica o gestor via client admin", async () => {
    const mock = createSupabaseMock();
    serverMock.createClient.mockResolvedValue(mock.supabase);
    mock.queueResult({
      data: { observacoes: null, gestor_id: "func-1", numero: 15, cargos: { nome: "Estoquista" } },
    }); // busca da vaga
    mock.queueResult({ error: null }); // update

    const adminClientMock = createSupabaseMock();
    adminMock.createAdminClient.mockReturnValue(adminClientMock.supabase);
    adminClientMock.queueResult({ data: { id: "profile-gestor-3" } });

    const result = await cancelarVaga("vaga-1", "vaga não é mais necessária");

    expect(result.error).toBeNull();
    expect(mock.updates[0].payload).toMatchObject({
      situacao: "cancelado",
      observacoes: "Cancelado: vaga não é mais necessária",
    });
    expect(mock.rpc).toHaveBeenCalledWith(
      "fn_criar_notificacao",
      expect.objectContaining({ p_destinatario_id: "profile-gestor-3", p_tipo: "vaga_cancelada" })
    );
  });
});

describe("atualizarStatusExperiencia", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("período 1 grava experiencia_1_status", async () => {
    const mock = createSupabaseMock();
    serverMock.createClient.mockResolvedValue(mock.supabase);
    mock.queueResult({ error: null });

    const result = await atualizarStatusExperiencia("vaga-1", 1, "aprovado");

    expect(result.error).toBeNull();
    expect(mock.updates[0].payload).toEqual({ experiencia_1_status: "aprovado" });
  });

  it("período 2 grava experiencia_2_status", async () => {
    const mock = createSupabaseMock();
    serverMock.createClient.mockResolvedValue(mock.supabase);
    mock.queueResult({ error: null });

    const result = await atualizarStatusExperiencia("vaga-1", 2, "reprovado");

    expect(result.error).toBeNull();
    expect(mock.updates[0].payload).toEqual({ experiencia_2_status: "reprovado" });
  });
});
