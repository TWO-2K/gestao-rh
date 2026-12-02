"use server";

import { getVagasParaExportar, type VagasFiltro } from "@/lib/data/vagas";

export async function buscarVagasParaExportar(filtro: VagasFiltro) {
  return getVagasParaExportar(filtro);
}
