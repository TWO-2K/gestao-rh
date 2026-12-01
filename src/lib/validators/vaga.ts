import { z } from "zod";

export const vagaFormSchema = z
  .object({
    unidade_id: z.string().uuid("Selecione a unidade"),
    cargo_id: z.string().uuid("Selecione o cargo"),
    setor_id: z.string().uuid("Selecione o setor"),
    horario_trabalho_id: z.string().uuid().optional().or(z.literal("")),
    gestor_id: z.string().uuid().optional().or(z.literal("")),
    motivo: z.enum(["substituicao", "aumento_de_quadro"]),
    colaborador_substituido: z.string().optional().or(z.literal("")),
    justificativa: z.string().optional().or(z.literal("")),
    data_abertura: z.string().min(1, "Informe a data de abertura"),
    sla_dias: z.number().int().min(1).max(365),
    numero_senior: z.string().optional().or(z.literal("")),
    candidato_aprovado: z.string().optional().or(z.literal("")),
    data_fechamento: z.string().optional().or(z.literal("")),
    data_admissao: z.string().optional().or(z.literal("")),
    observacoes: z.string().optional().or(z.literal("")),
  })
  .refine(
    (data) => {
      if (!data.data_admissao || !data.data_abertura) return true;
      return new Date(data.data_admissao) >= new Date(data.data_abertura);
    },
    {
      message: "A data de admissão não pode ser anterior à abertura da vaga",
      path: ["data_admissao"],
    }
  )
  .refine((data) => !data.data_fechamento || !!data.data_admissao, {
    message: "Informe a data de admissão para fechar a vaga",
    path: ["data_admissao"],
  })
  .refine((data) => !data.data_fechamento || !!data.candidato_aprovado?.trim(), {
    message: "Informe o(a) candidato(a) aprovado(a) para fechar a vaga",
    path: ["candidato_aprovado"],
  })
  .refine(
    (data) => data.motivo !== "substituicao" || !!data.colaborador_substituido?.trim(),
    {
      message: "Informe o(a) colaborador(a) a ser substituído(a)",
      path: ["colaborador_substituido"],
    }
  );

export type VagaFormValues = z.infer<typeof vagaFormSchema>;

// Subconjunto de campos que um gestor solicitante pode preencher no Portal do
// Gestor — sem acesso a recrutador, situação, candidato ou datas de fechamento.
export const solicitarVagaSchema = z
  .object({
    unidade_id: z.string().uuid().optional().or(z.literal("")),
    cargo_id: z.string().uuid("Selecione o cargo"),
    setor_id: z.string().uuid("Selecione o setor"),
    motivo: z.enum(["substituicao", "aumento_de_quadro"]),
    colaborador_substituido: z.string().optional().or(z.literal("")),
    horario_trabalho_id: z.string().uuid().optional().or(z.literal("")),
    justificativa: z.string().optional().or(z.literal("")),
  })
  .refine(
    (data) => data.motivo !== "substituicao" || !!data.colaborador_substituido?.trim(),
    {
      message: "Informe o(a) colaborador(a) a ser substituído(a)",
      path: ["colaborador_substituido"],
    }
  );

export type SolicitarVagaValues = z.infer<typeof solicitarVagaSchema>;
