import { z } from "zod";

export const unidadeFormSchema = z.object({
  nome: z.string().trim().min(1, "Informe o nome da unidade"),
  codigo: z.string().trim(),
});

export type UnidadeFormValues = z.infer<typeof unidadeFormSchema>;
