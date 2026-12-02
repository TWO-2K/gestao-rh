"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { criarUsuario } from "@/lib/actions/usuarios";
import type { Usuario } from "@/components/usuarios/usuarios-lista";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import type { PapelUsuario } from "@/types/database";

type Opcao = { id: string; nome: string };
type FuncionarioOpcao = {
  id: string;
  nome: string;
  email: string | null;
  unidade_id: string | null;
};

export function NovoUsuarioForm({
  unidades,
  funcionarios,
  papelAtor,
  onAdicionarOtimista,
}: {
  unidades: Opcao[];
  funcionarios: FuncionarioOpcao[];
  papelAtor: PapelUsuario;
  onAdicionarOtimista?: (usuario: Usuario) => void;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const [funcionarioId, setFuncionarioId] = useState("");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [papel, setPapel] = useState<PapelUsuario>("recrutador");
  const [unidadeIds, setUnidadeIds] = useState<string[]>([]);

  function toggleUnidade(id: string) {
    setUnidadeIds((prev) => (prev.includes(id) ? prev.filter((u) => u !== id) : [...prev, id]));
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!funcionarioId) {
      toast.error("Selecione o funcionário a promover");
      return;
    }
    const funcionario = funcionarios.find((f) => f.id === funcionarioId);
    const unidadesSelecionadas =
      papel === "gerente" || papel === "gestor"
        ? unidades.filter((u) => unidadeIds.includes(u.id))
        : [];

    const dadosEnvio = { funcionarioId, email, senha, papel };

    setOpen(false);
    setFuncionarioId("");
    setEmail("");
    setSenha("");
    setPapel("recrutador");
    setUnidadeIds([]);

    startTransition(async () => {
      onAdicionarOtimista?.({
        id: `otimista-${dadosEnvio.funcionarioId}`,
        papel: dadosEnvio.papel,
        funcionario_id: dadosEnvio.funcionarioId,
        nome: funcionario?.nome ?? "",
        email: dadosEnvio.email,
        bloqueado: false,
        unidades: unidadesSelecionadas,
      });
      const result = await criarUsuario({
        funcionarioId: dadosEnvio.funcionarioId,
        email: dadosEnvio.email,
        senha: dadosEnvio.senha,
        papel: dadosEnvio.papel,
        unidadeIds: unidadesSelecionadas.map((u) => u.id),
      });
      if (result.error) {
        toast.error(result.error);
        return;
      }
      toast.success("Usuário criado");
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button />}>Novo usuário</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Novo usuário</DialogTitle>
          <DialogDescription>
            O funcionário precisa já estar cadastrado em Cadastros → Funcionários. Ao
            selecionar, o e-mail cadastrado é preenchido automaticamente; se o funcionário
            ainda não tiver e-mail, informe um aqui.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <Label className="text-xs text-muted-foreground">Funcionário</Label>
            <Select
              value={funcionarioId || null}
              onValueChange={(v) => {
                setFuncionarioId(v ?? "");
                const funcionario = funcionarios.find((f) => f.id === v);
                setEmail(funcionario?.email ?? "");
                setUnidadeIds(funcionario?.unidade_id ? [funcionario.unidade_id] : []);
              }}
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Selecione o funcionário">
                  {(value: string | null) =>
                    funcionarios.find((f) => f.id === value)?.nome ?? "Selecione o funcionário"
                  }
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {funcionarios.length === 0 ? (
                  <div className="px-2 py-1.5 text-sm text-muted-foreground">
                    Nenhum funcionário disponível
                  </div>
                ) : (
                  funcionarios.map((f) => (
                    <SelectItem key={f.id} value={f.id}>
                      {f.nome}
                    </SelectItem>
                  ))
                )}
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-1">
            <Label className="text-xs text-muted-foreground">E-mail</Label>
            <Input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nome@maisbarato.com"
              disabled={!!funcionarios.find((f) => f.id === funcionarioId)?.email}
            />
          </div>
          <div className="flex flex-col gap-1">
            <Label className="text-xs text-muted-foreground">Senha inicial</Label>
            <Input
              type="text"
              value={senha}
              onChange={(e) => setSenha(e.target.value)}
              placeholder="Mínimo 6 caracteres"
            />
          </div>
          <div className="flex flex-col gap-1">
            <Label className="text-xs text-muted-foreground">Papel</Label>
            <Select
              value={papel}
              onValueChange={(v) => {
                const novoPapel = v as typeof papel;
                setPapel(novoPapel);
                if (novoPapel !== "gerente" && novoPapel !== "gestor") setUnidadeIds([]);
              }}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {papelAtor === "admin" && (
                  <SelectItem value="admin">Administrador</SelectItem>
                )}
                <SelectItem value="diretoria">Diretoria</SelectItem>
                <SelectItem value="gerente">Gerente</SelectItem>
                <SelectItem value="gestor">Gestor(a) solicitante</SelectItem>
                <SelectItem value="coordenador_rh">Coordenador(a) de RH</SelectItem>
                <SelectItem value="recrutador">Recrutador(a)</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {(papel === "gerente" || papel === "gestor") && (
          <div className="flex flex-col gap-1.5">
            <Label className="text-xs text-muted-foreground">Unidades com acesso</Label>
            <div className="flex flex-wrap gap-3">
              {unidades.map((u) => (
                <label key={u.id} className="flex items-center gap-1.5 text-sm">
                  <input
                    type="checkbox"
                    checked={unidadeIds.includes(u.id)}
                    onChange={() => toggleUnidade(u.id)}
                    className="size-4 rounded border-input"
                  />
                  {u.nome}
                </label>
              ))}
            </div>
          </div>
          )}

          <DialogFooter>
            <Button type="submit" disabled={isPending}>
              {isPending ? "Criando..." : "Criar usuário"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
