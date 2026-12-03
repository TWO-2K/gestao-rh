import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

type PushEntrega = {
  id: string;
  destinatarioNome: string;
  titulo: string;
  status: string;
  total_subscriptions: number;
  sucesso_subscriptions: number;
  erro: string | null;
  created_at: string;
};

const STATUS_LABEL: Record<string, string> = {
  enviado: "Enviado",
  parcial: "Parcial",
  falhou: "Falhou",
  sem_subscription: "Sem dispositivo",
};

const STATUS_BADGE_VARIANT: Record<string, string> = {
  enviado: "bg-emerald-600 text-white border-emerald-600 dark:bg-emerald-500 dark:border-emerald-500",
  parcial: "bg-amber-500 text-white border-amber-500 dark:bg-amber-500 dark:border-amber-500",
  falhou: "bg-red-600 text-white border-red-600 dark:bg-red-500 dark:border-red-500",
  sem_subscription: "bg-slate-500 text-white border-slate-500 dark:bg-slate-600 dark:border-slate-600",
};

export function PushEntregasCard({ entregas }: { entregas: PushEntrega[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Log de envio de push</CardTitle>
        <CardDescription>
          Últimas tentativas de envio pelo servidor. Cobre só o envio daqui — a entrega final no
          aparelho depende do serviço de push do navegador/SO do destinatário.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {entregas.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhuma tentativa de envio registrada ainda.</p>
        ) : (
          <ul className="flex max-h-80 flex-col gap-3 overflow-y-auto">
            {entregas.map((entrega) => (
              <li key={entrega.id} className="flex flex-col gap-1 text-sm">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex flex-col">
                    <span className="font-medium">{entrega.titulo}</span>
                    <span className="text-xs text-muted-foreground">{entrega.destinatarioNome}</span>
                  </div>
                  <Badge className={STATUS_BADGE_VARIANT[entrega.status]}>
                    {STATUS_LABEL[entrega.status] ?? entrega.status}
                  </Badge>
                </div>
                <div className="text-xs text-muted-foreground">
                  {new Date(entrega.created_at).toLocaleString("pt-BR")} ·{" "}
                  {entrega.sucesso_subscriptions}/{entrega.total_subscriptions} dispositivo(s)
                  {entrega.erro ? ` · ${entrega.erro}` : ""}
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
