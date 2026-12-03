"use client";

import { useOptimistic, useState } from "react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { PAPEL_BADGE_VARIANT, PAPEL_LABEL } from "@/lib/constants";
import type { PapelUsuario } from "@/types/database";
import { NovoUsuarioForm } from "@/components/usuarios/novo-usuario-form";
import { EditarUsuarioDialog } from "@/components/usuarios/editar-usuario-dialog";
import { RedefinirSenhaDialog } from "@/components/usuarios/redefinir-senha-dialog";
import { BloqueioToggle } from "@/components/usuarios/bloqueio-toggle";

type Opcao = { id: string; nome: string };
type ColaboradorOpcao = {
  id: string;
  nome: string;
  email: string | null;
  unidade_id: string | null;
};
export type Usuario = {
  id: string;
  papel: PapelUsuario;
  colaborador_id: string | null;
  nome: string;
  email: string;
  bloqueado: boolean;
  unidades: { id: string; nome: string }[];
};

export function UsuariosLista({
  usuariosIniciais,
  unidades,
  colaboradores,
  papelAtor,
  isAdmin,
}: {
  usuariosIniciais: Usuario[];
  unidades: Opcao[];
  colaboradores: ColaboradorOpcao[];
  papelAtor: PapelUsuario;
  isAdmin: boolean;
}) {
  const [usuarios, adicionarOtimista] = useOptimistic(
    usuariosIniciais,
    (state, novo: Usuario) => [...state, novo]
  );
  const [busca, setBusca] = useState("");

  const colaboradorIdsPromovidos = new Set(
    usuarios.map((u) => u.colaborador_id).filter((id): id is string => !!id)
  );
  const colaboradoresDisponiveis = colaboradores.filter(
    (f) => !colaboradorIdsPromovidos.has(f.id)
  );

  const termo = busca.trim().toLowerCase();
  const usuariosFiltrados = termo
    ? usuarios.filter(
        (u) =>
          u.nome.toLowerCase().includes(termo) || u.email.toLowerCase().includes(termo)
      )
    : usuarios;

  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <Input
          placeholder="Buscar por nome ou e-mail..."
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          className="w-full rounded-md shadow-sm sm:w-80"
        />
        {isAdmin && (
          <NovoUsuarioForm
            unidades={unidades}
            colaboradores={colaboradoresDisponiveis}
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
            {usuariosFiltrados.map((u) => (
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
