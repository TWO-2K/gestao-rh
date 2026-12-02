import { Card, CardContent } from "@/components/ui/card";
import { SITUACAO_VAGA_LABEL } from "@/lib/constants";
import { cn } from "@/lib/utils";

export type HistoricoItem = {
  id: string;
  situacao_anterior: string | null;
  situacao_nova: string;
  tipo_evento: "situacao" | "suspensao" | "edicao";
  alterado_em: string;
  observacao: string | null;
  profiles: { colaboradores: { nome: string } | null } | null;
};

function formatarDataHora(data: string) {
  return new Date(data).toLocaleString("pt-BR");
}

export function VagaHistorico({ historico }: { historico: HistoricoItem[] }) {
  if (historico.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        Nenhuma alteração registrada ainda.
      </p>
    );
  }

  return (
    <Card className="[--card-spacing:--spacing(5)]">
      <CardContent>
        <div className="flex flex-col">
          {historico.map((item, index) => {
            const isUltimo = index === historico.length - 1;
            const dotClassName = cn(
              "mt-1 size-2.5 shrink-0 rounded-full border-2 border-background",
              item.tipo_evento === "suspensao"
                ? "bg-amber-500 dark:bg-amber-500"
                : item.tipo_evento === "edicao"
                  ? "bg-blue-500 dark:bg-blue-500"
                  : item.situacao_nova === "cancelado"
                    ? "bg-red-600 dark:bg-red-500"
                    : item.situacao_nova === "fechado"
                      ? "bg-slate-500 dark:bg-slate-600"
                      : "bg-emerald-600 dark:bg-emerald-500"
            );
            const titulo =
              item.tipo_evento === "suspensao" || item.tipo_evento === "edicao"
                ? item.observacao ?? "Vaga atualizada"
                : item.situacao_anterior
                  ? `${SITUACAO_VAGA_LABEL[item.situacao_anterior as keyof typeof SITUACAO_VAGA_LABEL]} → ${SITUACAO_VAGA_LABEL[item.situacao_nova as keyof typeof SITUACAO_VAGA_LABEL]}`
                  : `Vaga criada (${SITUACAO_VAGA_LABEL[item.situacao_nova as keyof typeof SITUACAO_VAGA_LABEL]})`;

            return (
              <div key={item.id} className="relative flex gap-3 pb-5 last:pb-0">
                {!isUltimo && (
                  <div className="absolute top-3 left-[4.5px] h-full w-px bg-border" />
                )}
                <div className={dotClassName} />
                <div className="flex flex-col gap-0.5">
                  <p className="text-sm font-medium">{titulo}</p>
                  {item.tipo_evento === "situacao" && item.observacao && (
                    <p className="text-xs text-muted-foreground">{item.observacao}</p>
                  )}
                  <p className="text-xs text-muted-foreground">
                    {formatarDataHora(item.alterado_em)}
                    {item.profiles?.colaboradores?.nome
                      ? ` · ${item.profiles.colaboradores.nome}`
                      : ""}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
