const janela = new Map<string, number>();
const JANELA_MS = 4000;

export function marcarAtualizacaoLocal(id: string) {
  janela.set(id, Date.now());
}

export function foiAtualizacaoLocal(id: string) {
  const ts = janela.get(id);
  if (ts === undefined) return false;
  return Date.now() - ts < JANELA_MS;
}
