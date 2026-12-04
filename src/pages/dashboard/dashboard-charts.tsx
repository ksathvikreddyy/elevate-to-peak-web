import { Bar, BarChart, CartesianGrid, ComposedChart, Label, Line, LineChart, Pie, PieChart, ReferenceLine, XAxis, YAxis } from 'recharts'

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@/components/ui/chart'
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty'
import { kfmt, money } from '@/domain/format'
import type { Computed } from '@/domain/revenue'
import { cn } from '@/lib/utils'
import { monthlySeries, neededSeries, pathSeries } from './metrics'

const axis = { tickLine: false, axisLine: false } as const

export function MonthlyChart({ D }: { D: Computed }) {
  const config = {
    projected: { label: 'Projected', color: 'var(--chart-4)' },
    actual: { label: 'Actual', color: 'var(--chart-1)' },
    lastYear: { label: String(D.year - 1), color: 'var(--chart-2)' },
    target: { label: 'Target / month', color: 'var(--chart-3)' },
    need: { label: 'Needed / month', color: 'var(--chart-5)' },
  } satisfies ChartConfig
  return (
    <Card className="lg:col-span-2">
      <CardHeader>
        <CardTitle>Monthly · projected vs actual</CardTitle>
        <CardDescription>Actuals for closed months, line = {D.year - 1}</CardDescription>
      </CardHeader>
      <CardContent>
        <ChartContainer config={config} className="aspect-auto h-72 w-full">
          <ComposedChart data={monthlySeries(D)} margin={{ top: 12 }}>
            <CartesianGrid vertical={false} />
            <XAxis dataKey="month" {...axis} />
            <YAxis tickFormatter={kfmt} width={44} {...axis} />
            <ChartTooltip content={<ChartTooltipContent />} />
            <ChartLegend content={<ChartLegendContent />} />
            <Bar dataKey="projected" fill="var(--color-projected)" radius={[3, 3, 0, 0]} />
            <Bar dataKey="actual" fill="var(--color-actual)" radius={[3, 3, 0, 0]} />
            <Line dataKey="lastYear" stroke="var(--color-lastYear)" strokeDasharray="2 4" strokeWidth={2} dot={false} />
            {D.t > 0 && <Line dataKey="target" stroke="var(--color-target)" strokeDasharray="6 4" strokeWidth={2} dot={false} />}
            {D.need != null && (
              <ReferenceLine y={D.need} stroke="var(--color-need)" strokeWidth={1.5}>
                <Label value={`${kfmt(D.need)}/mo needed`} position="insideTopRight" className="fill-destructive text-xs" />
              </ReferenceLine>
            )}
          </ComposedChart>
        </ChartContainer>
      </CardContent>
    </Card>
  )
}

export function TargetChart({ D, filtered }: { D: Computed; filtered: boolean }) {
  const config = {
    value: { label: 'Amount' },
    actual: { label: 'Actual', color: 'var(--chart-1)' },
    projected: { label: 'Projected', color: 'var(--chart-2)' },
    gap: { label: 'Gap', color: 'var(--chart-5)' },
  } satisfies ChartConfig
  const gapShort = D.gap != null && D.gap > 0
  const data = [
    { key: 'actual', value: Math.round(D.act), fill: 'var(--color-actual)' },
    { key: 'projected', value: Math.round(D.rem), fill: 'var(--color-projected)' },
    ...(gapShort ? [{ key: 'gap', value: Math.round(D.gap!), fill: 'var(--color-gap)' }] : []),
  ].filter((d) => d.value > 0)
  const centre = D.t ? `${Math.round((D.act / D.t) * 100)}%` : kfmt(D.act)
  const centreSub = D.t ? `${Math.round((D.fc / D.t) * 100)}% forecast` : 'actual'
  return (
    <Card>
      <CardHeader>
        <CardTitle>Target</CardTitle>
        <CardDescription>
          {D.t ? `${money(D.t)} for FY ${D.year}` : filtered ? 'Filtered: the target is practice-wide' : `No target set for FY ${D.year}`}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <ChartContainer config={config} className="mx-auto aspect-square h-56">
          <PieChart>
            <ChartTooltip content={<ChartTooltipContent hideLabel nameKey="key" />} />
            <Pie data={data} dataKey="value" nameKey="key" innerRadius={64} outerRadius={88} startAngle={90} endAngle={-270} strokeWidth={2}>
              <Label
                content={({ viewBox }) => {
                  if (!viewBox || !('cx' in viewBox) || !('cy' in viewBox)) return null
                  const cx = viewBox.cx ?? 0
                  const cy = viewBox.cy ?? 0
                  return (
                    <text x={cx} y={cy} textAnchor="middle" dominantBaseline="middle">
                      <tspan x={cx} y={cy - 6} className="fill-foreground text-3xl font-bold">
                        {centre}
                      </tspan>
                      <tspan x={cx} y={cy + 20} className="fill-muted-foreground text-xs">
                        {centreSub}
                      </tspan>
                    </text>
                  )
                }}
              />
            </Pie>
          </PieChart>
        </ChartContainer>
        <div className="grid grid-cols-3 gap-2 text-center">
          <Figure label="Actual" value={kfmt(D.act)} />
          <Figure label="Projected" value={kfmt(D.rem)} />
          <Figure label="Gap" value={D.gap == null ? '–' : kfmt(Math.abs(D.gap))} negative={gapShort} />
        </div>
      </CardContent>
    </Card>
  )
}

function Figure({ label, value, negative }: { label: string; value: string; negative?: boolean }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className={cn('text-lg font-semibold tabular-nums', negative && 'text-destructive')}>{value}</span>
    </div>
  )
}

export function PathChart({ D }: { D: Computed }) {
  const config = {
    actual: { label: 'Actual', color: 'var(--chart-1)' },
    forecast: { label: 'Forecast', color: 'var(--chart-2)' },
    target: { label: 'Target', color: 'var(--chart-3)' },
  } satisfies ChartConfig
  return (
    <Card>
      <CardHeader>
        <CardTitle>Path to target</CardTitle>
        <CardDescription>Cumulative actual and forecast</CardDescription>
      </CardHeader>
      <CardContent>
        <ChartContainer config={config} className="aspect-auto h-64 w-full">
          <LineChart data={pathSeries(D)} margin={{ top: 12 }}>
            <CartesianGrid vertical={false} />
            <XAxis dataKey="month" {...axis} />
            <YAxis tickFormatter={kfmt} width={44} {...axis} />
            <ChartTooltip content={<ChartTooltipContent />} />
            <ChartLegend content={<ChartLegendContent />} />
            <Line dataKey="actual" stroke="var(--color-actual)" strokeWidth={3} dot={false} />
            <Line dataKey="forecast" stroke="var(--color-forecast)" strokeWidth={2.5} strokeDasharray="7 4" dot={false} />
            {D.t > 0 && <Line dataKey="target" stroke="var(--color-target)" strokeWidth={2} strokeDasharray="6 4" dot={false} />}
          </LineChart>
        </ChartContainer>
      </CardContent>
    </Card>
  )
}

export function NeededChart({ D, filtered }: { D: Computed; filtered: boolean }) {
  const config = {
    projected: { label: 'Projected', color: 'var(--chart-2)' },
    shortfall: { label: 'Shortfall', color: 'var(--chart-5)' },
    need: { label: 'Needed / month', color: 'var(--chart-5)' },
  } satisfies ChartConfig
  return (
    <Card>
      <CardHeader>
        <CardTitle>Needed per remaining month</CardTitle>
        <CardDescription>{D.need != null ? `${money(D.need)} per open month to reach the target` : 'Projection vs needed run-rate'}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col">
        {D.t && D.open ? (
          <ChartContainer config={config} className="aspect-auto h-64 w-full">
            <BarChart data={neededSeries(D)} margin={{ top: 12 }}>
              <CartesianGrid vertical={false} />
              <XAxis dataKey="month" {...axis} />
              <YAxis tickFormatter={kfmt} width={44} {...axis} />
              <ChartTooltip content={<ChartTooltipContent />} />
              <ChartLegend content={<ChartLegendContent />} />
              <Bar dataKey="projected" stackId="need" fill="var(--color-projected)" />
              <Bar dataKey="shortfall" stackId="need" fill="var(--color-shortfall)" radius={[3, 3, 0, 0]} />
              {D.need != null && <ReferenceLine y={D.need} stroke="var(--color-need)" strokeWidth={1.5} />}
            </BarChart>
          </ChartContainer>
        ) : (
          <Empty className="border">
            <EmptyHeader>
              <EmptyTitle>{D.t ? 'Year closed' : filtered ? 'Clear filters to compare with target' : 'No target set'}</EmptyTitle>
              <EmptyDescription>
                {D.t
                  ? 'Every month of the year is closed.'
                  : filtered
                    ? 'The target is practice-wide, so it is only shown without filters.'
                    : `Add a revenue target for FY ${D.year} to see the needed run-rate.`}
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        )}
      </CardContent>
    </Card>
  )
}
