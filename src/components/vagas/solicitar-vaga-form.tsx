"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { solicitarVagaSchema, type SolicitarVagaValues } from "@/lib/validators/vaga";
import { atualizarMinhaSolicitacao, solicitarVaga } from "@/lib/actions/vagas";
import { marcarAtualizacaoLocal } from "@/lib/realtime-self-update";
import { MOTIVO_VAGA_LABEL } from "@/lib/constants";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type Opcao = { id: string; nome: string };

export function SolicitarVagaForm({
  cargos,
  setores,
  horariosTrabalho,
  cargoSetorMap,
  unidadesDisponiveis,
  vagaId,
  defaultValues,
  onSuccess,
}: {
  cargos: Opcao[];
  setores: Opcao[];
  horariosTrabalho: Opcao[];
  cargoSetorMap: Record<string, string[]>;
  unidadesDisponiveis?: Opcao[];
  vagaId?: string;
  defaultValues?: SolicitarVagaValues;
  onSuccess?: () => void;
}) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const mostrarSeletorUnidade = !vagaId && (unidadesDisponiveis?.length ?? 0) > 1;

  const {
    control,
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors },
  } = useForm<SolicitarVagaValues>({
    resolver: zodResolver(solicitarVagaSchema),
    defaultValues: defaultValues ?? { cargo_id: "", setor_id: "", motivo: "substituicao" },
  });

  const cargoId = watch("cargo_id");
  const motivo = watch("motivo");

  const setoresSugeridos = useMemo(() => {
    const ids = cargoSetorMap[cargoId] ?? [];
    return setores.filter((s) => ids.includes(s.id));
  }, [cargoId, cargoSetorMap, setores]);

  function handleCargoChange(id: string | null) {
    if (!id) return;
    setValue("cargo_id", id, { shouldValidate: true });
    const sugeridos = cargoSetorMap[id] ?? [];
    if (sugeridos.length === 1) {
      setValue("setor_id", sugeridos[0], { shouldValidate: true });
    }
  }

  function onSubmit(values: SolicitarVagaValues) {
    if (mostrarSeletorUnidade && !values.unidade_id) {
      toast.error("Selecione a unidade");
      return;
    }

    onSuccess?.();
    if (!vagaId) reset({ unidade_id: "", cargo_id: "", setor_id: "", motivo: "substituicao" });

    const toastId = toast.loading(vagaId ? "Salvando alterações..." : "Enviando solicitação...");
    startTransition(async () => {
      if (vagaId) marcarAtualizacaoLocal(vagaId);
      const result = vagaId
        ? await atualizarMinhaSolicitacao(vagaId, values)
        : await solicitarVaga(values);

      if (result.error) {
        toast.error(result.error, { id: toastId });
        router.refresh();
        return;
      }

      toast.success(
        vagaId ? "Solicitação atualizada" : "Solicitação enviada para aprovação do gerente",
        { id: toastId },
      );
      router.refresh();
    });
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4 text-sm">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {mostrarSeletorUnidade && (
          <div className="flex flex-col gap-2">
            <Label>Unidade</Label>
            <Controller
              control={control}
              name="unidade_id"
              render={({ field }) => (
                <Select value={field.value || null} onValueChange={field.onChange}>
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Selecione a unidade">
                      {(value: string | null) =>
                        unidadesDisponiveis?.find((u) => u.id === value)?.nome ??
                        "Selecione a unidade"
                      }
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {unidadesDisponiveis?.map((u) => (
                      <SelectItem key={u.id} value={u.id}>
                        {u.nome}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </div>
        )}
        <div className="flex flex-col gap-2">
          <Label>Cargo</Label>
          <Controller
            control={control}
            name="cargo_id"
            render={({ field }) => (
              <Select value={field.value || null} onValueChange={handleCargoChange}>
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Selecione o cargo">
                    {(value: string | null) =>
                      cargos.find((c) => c.id === value)?.nome ?? "Selecione o cargo"
                    }
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {cargos.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
          {errors.cargo_id && <p className="text-sm text-destructive">{errors.cargo_id.message}</p>}
        </div>

        <div className="flex flex-col gap-2">
          <Label>Setor</Label>
          <Controller
            control={control}
            name="setor_id"
            render={({ field }) => (
              <Select value={field.value || null} onValueChange={field.onChange}>
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Selecione o setor">
                    {(value: string | null) =>
                      setores.find((s) => s.id === value)?.nome ?? "Selecione o setor"
                    }
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {(setoresSugeridos.length > 0 ? setoresSugeridos : setores).map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
          {errors.setor_id && <p className="text-sm text-destructive">{errors.setor_id.message}</p>}
        </div>

        <div className="flex flex-col gap-2">
          <Label>Motivo</Label>
          <Controller
            control={control}
            name="motivo"
            render={({ field }) => (
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Selecione o motivo">
                    {(value: string | null) => (value && MOTIVO_VAGA_LABEL[value]) ?? "Selecione o motivo"}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(MOTIVO_VAGA_LABEL).map(([value, label]) => (
                    <SelectItem key={value} value={value}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
          {motivo === "aumento_de_quadro" && (
            <p className="text-xs text-amber-600 dark:text-amber-500">
              Esta solicitação será enviada para aprovação da diretoria antes de entrar em
              recrutamento.
            </p>
          )}
        </div>

        {motivo === "substituicao" && (
          <div className="flex flex-col gap-2">
            <Label htmlFor="colaborador_substituido">Colaborador(a) a ser substituído(a)</Label>
            <Input
              id="colaborador_substituido"
              placeholder="Nome do colaborador"
              {...register("colaborador_substituido")}
            />
            {errors.colaborador_substituido && (
              <p className="text-sm text-destructive">{errors.colaborador_substituido.message}</p>
            )}
          </div>
        )}

        <div className="flex flex-col gap-2">
          <Label>Horário de trabalho</Label>
          <Controller
            control={control}
            name="horario_trabalho_id"
            render={({ field }) => (
              <Select value={field.value || null} onValueChange={field.onChange}>
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Selecione o horário">
                    {(value: string | null) =>
                      horariosTrabalho.find((h) => h.id === value)?.nome ?? "Selecione o horário"
                    }
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {horariosTrabalho.map((h) => (
                    <SelectItem key={h.id} value={h.id}>
                      {h.nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="justificativa">Justificativa</Label>
        <Textarea
          id="justificativa"
          rows={3}
          placeholder="Ex.: substituição de fulano, que foi desligado"
          {...register("justificativa")}
        />
      </div>

      <div className="flex justify-end">
        <Button type="submit">{vagaId ? "Salvar alterações" : "Solicitar vaga"}</Button>
      </div>
    </form>
  );
}
