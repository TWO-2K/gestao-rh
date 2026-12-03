import { createClient } from "@/lib/supabase/server";
import type { Database, MotivoVaga, SituacaoVaga } from "@/types/database";

type VagaDetalhadaRow = Database["public"]["Views"]["vagas_detalhada"]["Row"];

// A view faz inner join com unidades/cargos/setores e as demais colunas vêm
// direto de `vagas` (NOT NULL na tabela) — mas o Postgres marca toda coluna
// de view como nullable no catálogo, então o gerador do Supabase tipa tudo
// como `| null`. Corrigimos aqui, no boundary onde os dados são buscados,
// para não precisar de `??`/non-null assertion espalhados pelos consumidores.
//
// Se criar/alterar uma view e for consumi-la no código: repita esse padrão
// (tipo corrigido aqui no arquivo de dados) em vez de importar
// `Database["public"]["Views"][...]`/`["Tables"][...]` direto nos
// componentes — senão o mesmo erro de build volta na próxima vez que
// `db:push` regenerar os tipos.
export type VagaDetalhada = Omit<
  VagaDetalhadaRow,
  | "id"
  | "numero"
  | "situacao"
  | "motivo"
  | "cargo_id"
  | "setor_id"
  | "unidade_id"
  | "unidade_nome"
  | "cargo_nome"
  | "setor_nome"
  | "created_at"
  | "data_abertura"
  | "updated_at"
  | "sla_dias"
  | "suspensa"
  | "experiencia_1_status"
  | "experiencia_2_status"
> & {
  id: NonNullable<VagaDetalhadaRow["id"]>;
  numero: NonNullable<VagaDetalhadaRow["numero"]>;
  situacao: NonNullable<VagaDetalhadaRow["situacao"]>;
  motivo: NonNullable<VagaDetalhadaRow["motivo"]>;
  cargo_id: NonNullable<VagaDetalhadaRow["cargo_id"]>;
  setor_id: NonNullable<VagaDetalhadaRow["setor_id"]>;
  unidade_id: NonNullable<VagaDetalhadaRow["unidade_id"]>;
  unidade_nome: NonNullable<VagaDetalhadaRow["unidade_nome"]>;
  cargo_nome: NonNullable<VagaDetalhadaRow["cargo_nome"]>;
  setor_nome: NonNullable<VagaDetalhadaRow["setor_nome"]>;
  created_at: NonNullable<VagaDetalhadaRow["created_at"]>;
  data_abertura: NonNullable<VagaDetalhadaRow["data_abertura"]>;
  updated_at: NonNullable<VagaDetalhadaRow["updated_at"]>;
  sla_dias: NonNullable<VagaDetalhadaRow["sla_dias"]>;
  suspensa: NonNullable<VagaDetalhadaRow["suspensa"]>;
  experiencia_1_status: NonNullable<VagaDetalhadaRow["experiencia_1_status"]>;
  experiencia_2_status: NonNullable<VagaDetalhadaRow["experiencia_2_status"]>;
};

export type VagasFiltro = {
  unidade_id?: string;
  situacao?: SituacaoVaga;
  setor_id?: string;
  cargo_id?: string;
  motivo?: MotivoVaga;
  horario_trabalho_id?: string;
  gestor_id?: string;
  recrutador_id?: string;
  status_sla?: string;
  busca?: string;
  suspensa?: boolean;
  data_abertura_de?: string;
  data_abertura_ate?: string;
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function aplicarFiltros<T extends { eq: any; or: any; gte: any; lte: any }>(
  query: T,
  filtro: VagasFiltro
): T {
  if (filtro.unidade_id) query = query.eq("unidade_id", filtro.unidade_id);
  if (filtro.situacao) query = query.eq("situacao", filtro.situacao);
  if (filtro.setor_id) query = query.eq("setor_id", filtro.setor_id);
  if (filtro.cargo_id) query = query.eq("cargo_id", filtro.cargo_id);
  if (filtro.motivo) query = query.eq("motivo", filtro.motivo);
  if (filtro.horario_trabalho_id) query = query.eq("horario_trabalho_id", filtro.horario_trabalho_id);
  if (filtro.gestor_id) query = query.eq("gestor_id", filtro.gestor_id);
  if (filtro.recrutador_id) query = query.eq("recrutador_id", filtro.recrutador_id);
  if (filtro.status_sla) query = query.eq("status_sla", filtro.status_sla);
  if (filtro.suspensa !== undefined) query = query.eq("suspensa", filtro.suspensa);
  if (filtro.data_abertura_de) query = query.gte("data_abertura", filtro.data_abertura_de);
  if (filtro.data_abertura_ate) query = query.lte("data_abertura", filtro.data_abertura_ate);
  if (filtro.busca) {
    query = query.or(
      `cargo_nome.ilike.%${filtro.busca}%,candidato_aprovado.ilike.%${filtro.busca}%,gestor_nome.ilike.%${filtro.busca}%`
    );
  }
  return query;
}

export async function getVagas(
  filtro: VagasFiltro = {},
  paginacao?: { pagina: number; porPagina: number }
) {
  const supabase = await createClient();
  let query = supabase
    .from("vagas_detalhada")
    .select("*", { count: "exact" })
    .order("numero", { ascending: false });

  query = aplicarFiltros(query, filtro);

  if (paginacao) {
    const from = (paginacao.pagina - 1) * paginacao.porPagina;
    const to = from + paginacao.porPagina - 1;
    query = query.range(from, to);
  }

  const { data, count, error } = await query;
  if (error) throw error;
  return { vagas: (data ?? []) as VagaDetalhada[], total: count ?? 0 };
}

export async function getVagaPorId(id: string): Promise<VagaDetalhada | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("vagas_detalhada")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return (data as VagaDetalhada | null) ?? null;
}

export async function getVagasParaExportar(filtro: VagasFiltro = {}) {
  const supabase = await createClient();
  let query = supabase
    .from("vagas_detalhada")
    .select("*")
    .order("numero", { ascending: false });

  query = aplicarFiltros(query, filtro);

  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []) as VagaDetalhada[];
}
