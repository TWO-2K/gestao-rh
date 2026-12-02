import { z } from "zod";

export const setorFormSchema = z.object({
  nome: z.string().trim().min(1, "Informe o nome do setor"),
});

export type SetorFormValues = z.infer<typeof setorFormSchema>;

export const horarioTrabalhoFormSchema = z.object({
  nome: z.string().trim().min(1, "Informe o nome do horário"),
});

export type HorarioTrabalhoFormValues = z.infer<typeof horarioTrabalhoFormSchema>;

export const cargoFormSchema = z.object({
  nome: z.string().trim().min(1, "Informe o nome do cargo"),
  setorIds: z.array(z.string().uuid()).min(1, "Selecione ao menos um setor"),
});

export type CargoFormValues = z.infer<typeof cargoFormSchema>;
