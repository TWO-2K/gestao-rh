export * from "./database.generated";

import { Constants } from "./database.generated";

export type PapelUsuario = (typeof Constants.public.Enums.papel_usuario)[number];
export type MotivoVaga = (typeof Constants.public.Enums.motivo_vaga)[number];
export type SituacaoVaga = (typeof Constants.public.Enums.situacao_vaga)[number];
export type StatusExperiencia = (typeof Constants.public.Enums.status_experiencia)[number];
export type StatusSla = "no_prazo" | "em_atraso" | "suspenso";
