import { z } from "zod";

export const colaboradorFormSchema = z.object({
  nome: z.string().trim().min(1, "Informe o nome do colaborador"),
  unidadeId: z.string().uuid().or(z.literal("")),
  email: z.string().trim().email("Informe um e-mail válido").or(z.literal("")),
  ehGestor: z.boolean(),
});

export type ColaboradorFormValues = z.infer<typeof colaboradorFormSchema>;
