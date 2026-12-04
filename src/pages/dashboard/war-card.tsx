import { ArrowRightIcon } from 'lucide-react'
import { Link } from 'react-router'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import type { WarItem, WarUrgency } from '@/domain/delivery'
import { kfmt, sum } from '@/domain/format'
import { cn } from '@/lib/utils'

const urgencyVariant: Record<WarUrgency, 'destructive' | 'secondary' | 'outline'> = {
  overdue: 'destructive',
  soon: 'secondary',
  none: 'outline',
  ok: 'outline',
}

/** Work at risk summary for the current year: count, overdue, still to bill, average days and the most urgent. */
export function WarCard({ items, year }: { items: WarItem[]; year: number }) {
  const overdue = items.filter((r) => r.urgency === 'overdue').length
  const stats = [
    { label: 'projects', value: String(items.length) },
    { label: 'overdue', value: String(overdue), negative: overdue > 0 },
    { label: 'still to bill', value: kfmt(sum(items.map((r) => r.rem))) },
    { label: 'avg days', value: items.length ? String(Math.round(sum(items.map((r) => r.days)) / items.length)) : '–' },
  ]
  return (
    <Card>
      <CardHeader>
        <CardTitle>Work at risk</CardTitle>
        <CardDescription>Projects without a PO or contract · FY {year}</CardDescription>
        <CardAction>
          <Button asChild variant="outline" size="sm">
            <Link to="/work-at-risk">
              Open
              <ArrowRightIcon data-icon="inline-end" />
            </Link>
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {items.length ? (
          <>
            <div className="grid grid-cols-4 gap-2">
              {stats.map((s) => (
                <div key={s.label} className="flex flex-col">
                  <span className={cn('text-lg font-semibold tabular-nums', s.negative && 'text-destructive')}>{s.value}</span>
                  <span className="text-xs text-muted-foreground">{s.label}</span>
                </div>
              ))}
            </div>
            <div className="flex flex-col divide-y">
              {items.slice(0, 4).map((r) => (
                <div key={r.project.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                  <span className="truncate">{r.project.name}</span>
                  <Badge variant={urgencyVariant[r.urgency]}>{r.label}</Badge>
                </div>
              ))}
            </div>
          </>
        ) : (
          <p className="py-6 text-center text-sm text-muted-foreground">No projects in WAR</p>
        )}
      </CardContent>
    </Card>
  )
}
