"use client";

import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import {
  ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";

const chartConfig = {
  quantidade: {
    label: "Vagas",
    color: "var(--chart-3)",
  },
} satisfies ChartConfig;

export function VagasPorResponsavelChart({
  data,
}: {
  data: { responsavel: string; quantidade: number }[];
}) {
  return (
    <ChartContainer config={chartConfig} className="aspect-auto h-64 w-full">
      <BarChart data={data} layout="vertical" margin={{ left: 12 }}>
        <CartesianGrid horizontal={false} />
        <XAxis type="number" allowDecimals={false} />
        <YAxis
          dataKey="responsavel"
          type="category"
          width={160}
          tickLine={false}
          axisLine={false}
        />
        <ChartTooltip content={<ChartTooltipContent />} />
        <Bar dataKey="quantidade" fill="var(--color-quantidade)" radius={4} />
      </BarChart>
    </ChartContainer>
  );
}
