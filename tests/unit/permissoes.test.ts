import { describe, expect, it, vi } from "vitest";
import { createSupabaseMock } from "./mocks/supabase";

const serverMock = vi.hoisted(() => ({ createClient: vi.fn() }));
vi.mock("@/lib/supabase/server", () => serverMock);

import { temPermissao, exigirPermissao } from "@/lib/auth/permissoes";

describe("temPermissao", () => {
  it("superadmin tem bypass para qualquer permissão, inclusive inexistente", () => {
    const profile = { is_superadmin: true, profile_permissoes: [] };
    expect(temPermissao(profile, "rh.permissao.inexistente")).toBe(true);
  });

  it("sem is_superadmin e sem vínculo retorna false", () => {
    const profile = {
      is_superadmin: false,
      profile_permissoes: [{ permissao_id: "rh.outra" }],
    };
    expect(temPermissao(profile, "rh.vagas.aprovar_diretoria")).toBe(false);
  });

  it("sem is_superadmin e com o vínculo certo retorna true", () => {
    const profile = {
      is_superadmin: false,
      profile_permissoes: [{ permissao_id: "rh.vagas.aprovar_diretoria" }],
    };
    expect(temPermissao(profile, "rh.vagas.aprovar_diretoria")).toBe(true);
  });
});

describe("exigirPermissao", () => {
  it("retorna erro quando não autenticado", async () => {
    const mock = createSupabaseMock();
    mock.getUser.mockResolvedValueOnce({ data: { user: null } });
    serverMock.createClient.mockResolvedValue(mock.supabase);

    const result = await exigirPermissao("rh.vagas.aprovar_diretoria");
    expect(result.error).toBe("Não autenticado");
  });

  it("retorna erro quando autenticado mas sem a permissão", async () => {
    const mock = createSupabaseMock();
    mock.queueResult({
      data: { is_superadmin: false, profile_permissoes: [] },
    });
    serverMock.createClient.mockResolvedValue(mock.supabase);

    const result = await exigirPermissao("rh.vagas.aprovar_diretoria");
    expect(result.error).toBe("Sem permissão");
  });

  it("retorna error: null quando o profile tem a permissão", async () => {
    const mock = createSupabaseMock();
    mock.queueResult({
      data: {
        is_superadmin: false,
        profile_permissoes: [{ permissao_id: "rh.vagas.aprovar_diretoria" }],
      },
    });
    serverMock.createClient.mockResolvedValue(mock.supabase);

    const result = await exigirPermissao("rh.vagas.aprovar_diretoria");
    expect(result.error).toBeNull();
  });

  it("retorna error: null para superadmin mesmo sem vínculo", async () => {
    const mock = createSupabaseMock();
    mock.queueResult({
      data: { is_superadmin: true, profile_permissoes: [] },
    });
    serverMock.createClient.mockResolvedValue(mock.supabase);

    const result = await exigirPermissao("rh.permissao.inexistente");
    expect(result.error).toBeNull();
  });
});
