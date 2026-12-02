"use client";

import { useOptimistic } from "react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { PAPEL_BADGE_VARIANT, PAPEL_LABEL } from "@/lib/constants";
import type { PapelUsuario } from "@/types/database";
import { NovoUsuarioForm } from "@/components/usuarios/novo-usuario-form";
import { EditarUsuarioDialog } from "@/components/usuarios/editar-usuario-dialog";
import { RedefinirSenhaDialog } from "@/components/usuarios/redefinir-senha-dialog";
import { BloqueioToggle } from "@/components/usuarios/bloqueio-toggle";

type Opcao = { id: string; nome: string };
type FuncionarioOpcao = {
  id: string;
  nome: string;
  email: string | null;
  unidade_id: string | null;
};
export type Usuario = {
  id: string;
  papel: PapelUsuario;
  funcionario_id: string | null;
  nome: string;
  email: string;
  bloqueado: boolean;
  unidades: { id: string; nome: string }[];
};

export function UsuariosLista({
  usuariosIniciais,
  unidades,
  funcionarios,
  papelAtor,
  isAdmin,
}: {
  usuariosIniciais: Usuario[];
  unidades: Opcao[];
  funcionarios: FuncionarioOpcao[];
  papelAtor: PapelUsuario;
  isAdmin: boolean;
}) {
  const [usuarios, adicionarOtimista] = useOptimistic(
    usuariosIniciais,
    (state, novo: Usuario) => [...state, novo]
  );

  const funcionarioIdsPromovidos = new Set(
    usuarios.map((u) => u.funcionario_id).filter((id): id is string => !!id)
  );
  const funcionariosDisponiveis = funcionarios.filter(
    (f) => !funcionarioIdsPromovidos.has(f.id)
  );

  return (
    <>
      <div className="flex justify-end">
        {isAdmin && (
          <NovoUsuarioForm
            unidades={unidades}
            funcionarios={funcionariosDisponiveis}
            papelAtor={papelAtor}
            onAdicionarOtimista={adicionarOtimista}
          />
        )}
      </div>

      <div className="overflow-hidden rounded-md border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nome</TableHead>
              <TableHead>E-mail</TableHead>
              <TableHead>Papel</TableHead>
              <TableHead>Unidades</TableHead>
              <TableHead>Status</TableHead>
              {isAdmin && <TableHead className="w-96" />}
            </TableRow>
          </TableHeader>
          <TableBody>
            {usuarios.map((u) => (
              <TableRow key={u.id} className={u.id.startsWith("otimista-") ? "opacity-60" : undefined}>
                <TableCell className="font-medium">{u.nome}</TableCell>
                <TableCell>{u.email}</TableCell>
                <TableCell>
                  <Badge variant="outline" className={cn("border", PAPEL_BADGE_VARIANT[u.papel])}>
                    {PAPEL_LABEL[u.papel]}
                  </Badge>
                </TableCell>
                <TableCell className="flex flex-wrap gap-1">
                  {u.unidades.length === 0 ? (
                    <span className="text-xs text-muted-foreground">
                      {u.papel === "admin" ||
                      u.papel === "diretoria" ||
                      u.papel === "recrutador" ||
                      u.papel === "coordenador_rh"
                        ? "Todas"
                        : "—"}
                    </span>
                  ) : (
                    u.unidades.map((un) => (
                      <Badge key={un.id} variant="outline">
                        {un.nome}
                      </Badge>
                    ))
                  )}
                </TableCell>
                <TableCell>
                  <Badge variant={u.bloqueado ? "secondary" : "default"}>
                    {u.bloqueado ? "Bloqueado" : "Ativo"}
                  </Badge>
                </TableCell>
                {isAdmin && (
                  <TableCell className="flex gap-2">
                    {!u.id.startsWith("otimista-") && (
                      <>
                        <EditarUsuarioDialog
                          id={u.id}
                          nomeAtual={u.nome}
                          papelAtual={u.papel}
                          unidadeIdsAtuais={u.unidades.map((un) => un.id)}
                          unidades={unidades}
                          papelAtor={papelAtor}
                        />
                        <RedefinirSenhaDialog id={u.id} />
                        <BloqueioToggle id={u.id} bloqueado={u.bloqueado} />
                      </>
                    )}
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </>
  );
}
