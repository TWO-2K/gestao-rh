import { z } from "zod";

export const funcionarioFormSchema = z.object({
  nome: z.string().trim().min(1, "Informe o nome do funcionário"),
  unidadeId: z.string().uuid().or(z.literal("")),
  email: z.string().trim().email("Informe um e-mail válido").or(z.literal("")),
  ehGestor: z.boolean(),
});

export type FuncionarioFormValues = z.infer<typeof funcionarioFormSchema>;
