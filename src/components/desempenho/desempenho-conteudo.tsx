import { AlertTriangle, Briefcase, CheckCircle2, Clock, ShieldCheck, TrendingUp } from "lucide-react";
import { getMetricasRecrutador, type MetricasRecrutadorFiltro } from "@/lib/data/dashboard-recrutador";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ExportarVagas } from "@/components/vagas/exportar-vagas";
import { FechamentosPorMesChart } from "@/components/dashboard/fechamentos-por-mes-chart";
import { MOTIVO_VAGA_LABEL } from "@/lib/constants";

export async function DesempenhoConteudo({
  recrutadorId,
  filtro,
}: {
  recrutadorId: string;
  filtro: MetricasRecrutadorFiltro;
}) {
  const metricas = await getMetricasRecrutador(recrutadorId, filtro);

  const kpis = [
    {
      label: "Vagas fechadas no período",
      valor: metricas.totalFechadas,
      icon: CheckCircle2,
      cor: "text-emerald-600",
    },
    {
      label: "Tempo médio de fechamento",
      valor: `${metricas.tempoMedioFechamento} dias`,
      icon: Clock,
      cor: "text-emerald-600",
    },
    {
      label: "SLA cumprido",
      valor: metricas.slaNoPrazoPct !== null ? `${metricas.slaNoPrazoPct}%` : "—",
      icon: ShieldCheck,
      cor: "text-primary",
    },
    {
      label: "Vagas em aberto (atual)",
      valor: metricas.totalAbertasAtual,
      icon: Briefcase,
      cor: "text-primary",
    },
    {
      label: "Em atraso (atual)",
      valor: metricas.totalEmAtrasoAtual,
      icon: AlertTriangle,
      cor: "text-red-600",
    },
    {
      label: "Taxa de sucesso",
      valor: metricas.taxaSucessoPct !== null ? `${metricas.taxaSucessoPct}%` : "—",
      icon: TrendingUp,
      cor: "text-emerald-600",
    },
  ];

  return (
    <>
      <div className="flex justify-end">
        <ExportarVagas vagas={metricas.vagasPeriodo} />
      </div>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
        {kpis.map((kpi) => (
          <Card key={kpi.label}>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                {kpi.label}
              </CardTitle>
              <kpi.icon className={`size-4 ${kpi.cor}`} />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{kpi.valor}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm font-medium">Fechamentos por mês</CardTitle>
        </CardHeader>
        <CardContent>
          <FechamentosPorMesChart data={metricas.fechamentosPorMes} />
        </CardContent>
      </Card>

      {metricas.porMotivo.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium">Fechamentos por motivo</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-6 gap-y-4 sm:gap-8">
            {metricas.porMotivo.map((item) => (
              <div key={item.motivo} className="flex flex-col">
                <span className="text-2xl font-bold">{item.quantidade}</span>
                <span className="text-sm text-muted-foreground">
                  {MOTIVO_VAGA_LABEL[item.motivo] ?? item.motivo}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </>
  );
}

export function DesempenhoConteudoSkeleton() {
  return (
    <>
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-24 w-full" />
        ))}
      </div>
      <Skeleton className="h-64 w-full" />
    </>
  );
}
