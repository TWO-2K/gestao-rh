import { z } from "zod";

const papelUsuarioEnum = z.enum([
  "diretoria",
  "recrutador",
  "gestor",
  "admin",
  "gerente",
  "coordenador_rh",
]);

export const criarUsuarioFormSchema = z.object({
  funcionarioId: z.string().uuid("Selecione o funcionário a promover"),
  email: z.string().trim().email("Informe um e-mail válido"),
  senha: z.string().min(6, "A senha deve ter ao menos 6 caracteres"),
  papel: papelUsuarioEnum,
  unidadeIds: z.array(z.string().uuid()),
});

export type CriarUsuarioFormValues = z.infer<typeof criarUsuarioFormSchema>;

export const atualizarUsuarioFormSchema = z.object({
  id: z.string().uuid(),
  papel: papelUsuarioEnum,
  unidadeIds: z.array(z.string().uuid()),
});

export type AtualizarUsuarioFormValues = z.infer<typeof atualizarUsuarioFormSchema>;

export const redefinirSenhaFormSchema = z.object({
  novaSenha: z.string().min(6, "A senha deve ter ao menos 6 caracteres"),
});

export type RedefinirSenhaFormValues = z.infer<typeof redefinirSenhaFormSchema>;
