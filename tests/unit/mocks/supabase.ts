import { vi } from "vitest";

type Result = { data?: unknown; error?: unknown };

/**
 * Mock mínimo e encadeável do client Supabase usado pelas Server Actions.
 * Cada chamada a `.from(tabela)` consome o próximo resultado da fila
 * (`queueResult`), na ordem em que as actions efetivamente fazem as
 * chamadas — não há matching por tabela, então os testes devem enfileirar
 * na mesma ordem do código sob teste.
 */
export function createSupabaseMock() {
  const queue: Result[] = [];
  const inserts: { table: string; payload: unknown }[] = [];
  const updates: { table: string; payload: unknown }[] = [];
  const rpc = vi.fn().mockResolvedValue({ data: null, error: null });
  const getUser = vi.fn().mockResolvedValue({ data: { user: { id: "user-1" } } });

  function next(): Result {
    return queue.shift() ?? { data: null, error: null };
  }

  function builder(table: string) {
    const chain: Record<string, unknown> = {};
    const resolved = () => Promise.resolve(next());

    chain.select = vi.fn(() => chain);
    chain.insert = vi.fn((payload: unknown) => {
      inserts.push({ table, payload });
      return chain;
    });
    chain.update = vi.fn((payload: unknown) => {
      updates.push({ table, payload });
      return chain;
    });
    chain.eq = vi.fn(() => chain);
    chain.is = vi.fn(() => chain);
    chain.order = vi.fn(() => chain);
    chain.single = vi.fn(() => resolved());
    chain.maybeSingle = vi.fn(() => resolved());
    chain.then = (onFulfilled: (r: Result) => unknown, onRejected?: (e: unknown) => unknown) =>
      resolved().then(onFulfilled, onRejected);

    return chain;
  }

  const supabase = {
    from: vi.fn((table: string) => builder(table)),
    rpc,
    auth: { getUser },
  };

  return {
    supabase,
    /** Enfileira o próximo resultado que um `.single()`/`.maybeSingle()`/await direto vai resolver. */
    queueResult(result: Result) {
      queue.push(result);
    },
    inserts,
    updates,
    rpc,
    getUser,
  };
}
