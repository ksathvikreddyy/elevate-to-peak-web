import { TrendingDownIcon, TrendingUpIcon } from 'lucide-react'
import { Bar, BarChart, LabelList, XAxis, YAxis } from 'recharts'

import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import { Progress } from '@/components/ui/progress'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { kfmt } from '@/domain/format'
import type { Computed, Dim } from '@/domain/revenue'
import { cn } from '@/lib/utils'
import { dimLabel, growth, ranking, type GrowthMode } from './metrics'

const rankConfig = {
  act: { label: 'Actual', color: 'var(--chart-1)' },
  rem: { label: 'Still projected', color: 'var(--chart-4)' },
} satisfies ChartConfig

const short = (s: string, n = 22) => (s.length > n ? `${s.slice(0, n - 1)}…` : s)

/** Top 10 by forecast: actual vs still projected, value and share. */
export function RankingCard({ D, dim }: { D: Computed; dim: Dim }) {
  const rows = ranking(D, dim).map((o) => ({
    ...o,
    act: Math.round(o.act),
    rem: Math.round(o.rem),
    value: `${kfmt(o.fc)} · ${Math.round(o.share * 100)}%`,
  }))
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          {dimLabel(dim)} ranking · {D.year}
        </CardTitle>
        <CardDescription>Top 10 by forecast · value and share of total</CardDescription>
      </CardHeader>
      <CardContent>
        {rows.length ? (
          <ChartContainer config={rankConfig} className="aspect-auto h-96 w-full">
            <BarChart data={rows} layout="vertical" margin={{ left: 4, right: 88 }}>
              <XAxis type="number" hide />
              <YAxis type="category" dataKey="label" width={150} tickLine={false} axisLine={false} tickFormatter={(v: string) => short(v)} />
              <ChartTooltip
                cursor={false}
                content={
                  <ChartTooltipContent
                    labelFormatter={(_, payload) => {
                      const o = payload?.[0]?.payload as (typeof rows)[number] | undefined
                      return o ? `${o.label}${o.sub ? ` · ${o.sub}` : ''}` : ''
                    }}
                  />
                }
              />
              <ChartLegend content={<ChartLegendContent />} />
              <Bar dataKey="act" stackId="fc" fill="var(--color-act)" maxBarSize={22} />
              <Bar dataKey="rem" stackId="fc" fill="var(--color-rem)" radius={[0, 4, 4, 0]} maxBarSize={22}>
                <LabelList dataKey="value" position="right" className="fill-foreground tabular-nums" fontSize={12} />
              </Bar>
            </BarChart>
          </ChartContainer>
        ) : (
          <p className="py-8 text-center text-muted-foreground">No revenue for FY {D.year}</p>
        )}
      </CardContent>
    </Card>
  )
}

/** Largest increases and decreases for the selected comparison. */
export function GrowthCard({ D, dim, mode, onModeChange }: { D: Computed; dim: Dim; mode: GrowthMode; onModeChange: (m: GrowthMode) => void }) {
  const g = growth(D, dim, mode)
  const cols = [
    { title: 'Growing', icon: TrendingUpIcon, rows: g.up, negative: false },
    { title: 'Declining', icon: TrendingDownIcon, rows: g.down, negative: true },
  ]
  return (
    <Card>
      <CardHeader>
        <CardTitle>Growth drivers</CardTitle>
        <CardDescription>By {dimLabel(dim).toLowerCase()}</CardDescription>
        <CardAction>
          <ToggleGroup type="single" variant="outline" size="sm" spacing={0} value={mode} onValueChange={(v) => v && onModeChange(v as GrowthMode)}>
            <ToggleGroupItem value="yoy">
              {D.year} vs {D.year - 1}
            </ToggleGroupItem>
            <ToggleGroupItem value="ytd">YTD vs LY</ToggleGroupItem>
            <ToggleGroupItem value="mom">Last month</ToggleGroupItem>
          </ToggleGroup>
        </CardAction>
      </CardHeader>
      <CardContent className="grid gap-6 md:grid-cols-2">
        {cols.map((c) => (
          <div key={c.title} className="flex min-w-0 flex-col gap-3">
            <div className={cn('flex items-center gap-1.5 text-sm font-medium', c.negative && 'text-destructive')}>
              <c.icon className="size-4" />
              {c.title}
            </div>
            {c.rows.length ? (
              c.rows.map((o) => (
                <div key={o.k} className="flex flex-col gap-1">
                  <div className="flex items-baseline justify-between gap-2 text-sm">
                    <span className="truncate" title={o.sub ? `${o.label} · ${o.sub}` : o.label}>
                      {o.label}
                    </span>
                    <span className={cn('shrink-0 font-medium tabular-nums', c.negative && 'text-destructive')}>
                      {o.d > 0 ? '+' : ''}
                      {kfmt(o.d)}
                    </span>
                  </div>
                  <Progress
                    value={(Math.abs(o.d) / g.max) * 100}
                    className={cn('h-1.5', c.negative && '*:data-[slot=progress-indicator]:bg-destructive')}
                  />
                </div>
              ))
            ) : (
              <p className="text-sm text-muted-foreground">Nothing {c.negative ? 'declining' : 'growing'}</p>
            )}
          </div>
        ))}
      </CardContent>
    </Card>
  )
}
