import { Bar, BarChart, CartesianGrid, ReferenceLine, XAxis, YAxis } from 'recharts'

import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import { MO, kfmt } from '@/domain/format'

const config = {
  Actual: { label: 'Actual', color: 'var(--chart-1)' },
  Confirmed: { label: 'Confirmed projection', color: 'var(--chart-2)' },
  Pipeline: { label: 'Pipeline', color: 'var(--chart-3)' },
} satisfies ChartConfig

/** Stacked monthly bars: actuals for closed months, confirmed projection and pipeline for open months, monthly target line. */
export function PipelineChart({ C, P, closed, target }: { C: number[]; P: number[]; closed: boolean[]; target: number }) {
  const data = MO.map((m, i) => ({
    month: m,
    Actual: closed[i] ? Math.round(C[i]) : 0,
    Confirmed: closed[i] ? 0 : Math.round(C[i]),
    Pipeline: closed[i] ? 0 : Math.round(P[i]),
  }))
  return (
    <ChartContainer config={config} className="aspect-auto h-72 w-full">
      <BarChart data={data} accessibilityLayer>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="month" tickLine={false} axisLine={false} />
        <YAxis tickFormatter={kfmt} tickLine={false} axisLine={false} width={48} />
        <ChartTooltip content={<ChartTooltipContent />} />
        <ChartLegend content={<ChartLegendContent />} />
        <Bar dataKey="Actual" stackId="a" fill="var(--color-Actual)" />
        <Bar dataKey="Confirmed" stackId="a" fill="var(--color-Confirmed)" />
        <Bar dataKey="Pipeline" stackId="a" fill="var(--color-Pipeline)" radius={[4, 4, 0, 0]} />
        {target > 0 && (
          <ReferenceLine
            y={target / 12}
            stroke="var(--chart-5)"
            strokeDasharray="6 4"
            label={{ value: 'Monthly target', position: 'insideTopRight', fill: 'var(--muted-foreground)', fontSize: 12 }}
          />
        )}
      </BarChart>
    </ChartContainer>
  )
}
