export const MARCA = {
  nome: "+B Mais Barato",
  grupo: "Grupo +B",
  logoSupermercado: "/brand/mais-barato-logo.png",
  logoFarma: "/brand/mais-farma-logo.png",
};

export const MOTIVO_VAGA_LABEL: Record<string, string> = {
  substituicao: "Substituição",
  aumento_de_quadro: "Aumento de Quadro",
};

export const SITUACAO_VAGA_LABEL: Record<string, string> = {
  pendente_gerente: "Aguardando gerente",
  aguardando_diretoria: "Aguardando diretoria",
  aguardando_rh: "Aguardando RH",
  em_aberto: "Em aberto",
  fechado: "Fechado",
  cancelado: "Cancelado",
  rejeitado: "Rejeitado",
};

export const STATUS_SLA_LABEL: Record<string, string> = {
  no_prazo: "No Prazo",
  em_atraso: "Em Atraso",
  suspenso: "Suspenso",
};

export const STATUS_SLA_BADGE_VARIANT: Record<string, string> = {
  no_prazo: "bg-emerald-600 text-white border-emerald-600 dark:bg-emerald-500 dark:border-emerald-500",
  em_atraso: "bg-red-600 text-white border-red-600 dark:bg-red-500 dark:border-red-500",
  suspenso: "bg-amber-500 text-white border-amber-500 dark:bg-amber-500 dark:border-amber-500",
};

export const SITUACAO_BADGE_VARIANT: Record<string, string> = {
  pendente_gerente: "bg-orange-500 text-white border-orange-500 dark:bg-orange-500 dark:border-orange-500",
  aguardando_diretoria: "bg-amber-500 text-white border-amber-500 dark:bg-amber-500 dark:border-amber-500",
  aguardando_rh: "bg-cyan-600 text-white border-cyan-600 dark:bg-cyan-500 dark:border-cyan-500",
  em_aberto: "bg-emerald-600 text-white border-emerald-600 dark:bg-emerald-500 dark:border-emerald-500",
  fechado: "bg-slate-500 text-white border-slate-500 dark:bg-slate-600 dark:border-slate-600",
  cancelado: "bg-red-600 text-white border-red-600 dark:bg-red-500 dark:border-red-500",
  rejeitado: "bg-rose-800 text-white border-rose-800 dark:bg-rose-700 dark:border-rose-700",
};

export const STATUS_EXPERIENCIA_LABEL: Record<string, string> = {
  pendente: "Pendente",
  aprovado: "Aprovado",
  reprovado: "Reprovado",
};

export const STATUS_EXPERIENCIA_BADGE_VARIANT: Record<string, string> = {
  aprovado: "bg-emerald-600 text-white border-emerald-600 dark:bg-emerald-500 dark:border-emerald-500",
  reprovado: "bg-red-600 text-white border-red-600 dark:bg-red-500 dark:border-red-500",
};

export const PAPEL_LABEL: Record<string, string> = {
  admin: "Administrador",
  diretoria: "Diretoria",
  recrutador: "Recrutador(a)",
  gestor: "Gestor(a) solicitante",
  gerente: "Gerente",
  coordenador_rh: "Coordenador(a) de RH",
};

export const PAPEL_BADGE_VARIANT: Record<string, string> = {
  admin: "bg-red-600 text-white border-red-600 dark:bg-red-500 dark:border-red-500",
  diretoria: "bg-primary text-primary-foreground border-primary",
  recrutador: "bg-blue-600 text-white border-blue-600 dark:bg-blue-500 dark:border-blue-500",
  gestor: "bg-amber-600 text-white border-amber-600 dark:bg-amber-500 dark:border-amber-500",
  gerente: "bg-violet-600 text-white border-violet-600 dark:bg-violet-500 dark:border-violet-500",
  coordenador_rh: "bg-cyan-600 text-white border-cyan-600 dark:bg-cyan-500 dark:border-cyan-500",
};

// Tipos de notificação válidos no app (a tabela guarda `tipo` como texto livre —
// novos tipos entram aqui, sem precisar de migration).
export type TipoNotificacao =
  | "teste"
  | "vaga_fechada"
  | "vaga_rejeitada"
  | "vaga_aprovada"
  | "vaga_pendente_aprovacao"
  | "vaga_pendente_gerente"
  | "vaga_aprovada_gerente"
  | "vaga_rejeitada_gerente"
  | "vaga_pendente_rh"
  | "vaga_aprovada_rh"
  | "vaga_rejeitada_rh"
  | "vaga_cancelada"
  | "experiencia_1_vencendo"
  | "experiencia_2_vencendo"
  | "vaga_sla_vencendo"
  | "vaga_sla_atrasada";

export const TIPO_NOTIFICACAO_LABEL: Record<string, string> = {
  teste: "Notificação de teste",
  vaga_fechada: "Vaga fechada",
  vaga_rejeitada: "Solicitação rejeitada",
  vaga_aprovada: "Solicitação aprovada",
  vaga_pendente_aprovacao: "Aguardando aprovação",
  vaga_pendente_gerente: "Aguardando aprovação do gerente",
  vaga_aprovada_gerente: "Aprovada pelo gerente",
  vaga_rejeitada_gerente: "Rejeitada pelo gerente",
  vaga_pendente_rh: "Aguardando validação do RH",
  vaga_aprovada_rh: "Aprovada pelo RH",
  vaga_rejeitada_rh: "Rejeitada pelo RH",
  vaga_cancelada: "Vaga cancelada",
  experiencia_1_vencendo: "1º período de experiência vencendo",
  experiencia_2_vencendo: "2º período de experiência vencendo",
  vaga_sla_vencendo: "SLA da vaga vencendo",
  vaga_sla_atrasada: "SLA da vaga atrasado",
};
