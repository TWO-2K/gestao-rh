"use client";

import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DateRangeFilter } from "@/components/shared/date-range-filter";
import { useUrlFilter } from "@/hooks/use-url-filter";

type Opcao = { id: string; nome: string };

export function DashboardRecrutadorFiltros({
  recrutadores = [],
  isAdmin = false,
}: {
  recrutadores?: Opcao[];
  isAdmin?: boolean;
}) {
  const { searchParams, setParam } = useUrlFilter();

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
      {isAdmin && (
        <div className="flex flex-col gap-1.5">
          <Label className="text-xs text-muted-foreground">Recrutador</Label>
          <Select
            value={searchParams.get("recrutador_id") ?? ""}
            onValueChange={(v) => setParam("recrutador_id", v)}
          >
            <SelectTrigger className="w-full rounded-md shadow-sm sm:w-56">
              <SelectValue placeholder="Selecione um recrutador">
                {(value: string | null) =>
                  recrutadores.find((r) => r.id === value)?.nome ?? "Selecione um recrutador"
                }
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              {recrutadores.map((r) => (
                <SelectItem key={r.id} value={r.id}>
                  {r.nome}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      <DateRangeFilter
        label="Período (data de abertura)"
        defaultValueDe={searchParams.get("data_abertura_de") ?? ""}
        defaultValueAte={searchParams.get("data_abertura_ate") ?? ""}
        onChangeDe={(v) => setParam("data_abertura_de", v || null)}
        onChangeAte={(v) => setParam("data_abertura_ate", v || null)}
        inputClassName="min-w-0 flex-1 rounded-md shadow-sm"
      />
    </div>
  );
}
