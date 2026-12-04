import { useMemo, useState } from 'react'
import { PencilIcon, PlusIcon, Trash2Icon } from 'lucide-react'
import { toast } from 'sonner'

import { useConfirm } from '@/components/app/confirm-dialog'
import { KpiCard, KpiGrid } from '@/components/app/kpi-card'
import { PageHeader } from '@/components/app/page-header'
import { PageError, PageLoading } from '@/components/app/page-state'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { deleteTarget } from '@/data/mutations'
import { useAppData } from '@/data/queries'
import { closedMonths } from '@/domain/calendar'
import { CURRENT_YEAR, money, pct } from '@/domain/format'
import { compute, targetOf } from '@/domain/revenue'
import { targetYears } from '@/pages/admin/admin'
import { TargetDialog } from '@/pages/admin/target-dialog'
import { cn } from '@/lib/utils'

export function TargetsPage() {
  const data = useAppData()
  const { projects, idx, fi, targets, revenueRows } = data
  const [dialog, setDialog] = useState<{ open: boolean; year: number | null }>({ open: false, year: null })
  const { confirm, dialog: confirmDialog } = useConfirm()
  const cy = CURRENT_YEAR()

  const rows = useMemo(
    () =>
      targetYears(revenueRows, targets, cy).map((y) => {
        const t = targetOf(targets, y)
        return { year: y, t, D: compute(projects, idx, closedMonths(fi, y), t, y) }
      }),
    [projects, idx, fi, targets, revenueRows, cy],
  )

  if (data.isLoading) return <PageLoading />
  if (data.error) return <PageError error={data.error} />

  const now = rows.find((r) => r.year === cy)!
  const gap = now.D.gap
  const firstWithout = [...rows].reverse().find((r) => r.year >= cy && !r.t)?.year ?? cy + 1

  async function remove(year: number) {
    const ok = await confirm({
      title: `Delete the FY ${year} target?`,
      description: 'The dashboard and reports will show the target as not set.',
      confirmLabel: 'Delete',
      destructive: true,
    })
    if (!ok) return
    try {
      await deleteTarget(year)
      toast.success(`FY ${year} target deleted.`)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e))
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Targets"
        description="Yearly revenue targets for the practice."
        actions={
          <Button onClick={() => setDialog({ open: true, year: null })}>
            <PlusIcon data-icon="inline-start" />
            Set target
          </Button>
        }
      />
      <KpiGrid className="lg:grid-cols-4 xl:grid-cols-4">
        <KpiCard highlight label={`Target FY ${cy}`} value={now.t ? money(now.t) : 'Not set'} sub={now.t ? `${money(now.t / 12)} per month` : undefined} />
        <KpiCard label="Actual to date" value={money(now.D.act)} sub={now.t ? `${pct(now.D.act, now.t)} of target` : `${now.D.nClosed} months closed`} />
        <KpiCard label="Forecast" value={money(now.D.fc)} sub={now.t ? `${pct(now.D.fc, now.t)} of target` : 'Actual + projected'} />
        <KpiCard
          label="Gap to target"
          value={gap == null ? '–' : gap > 0 ? money(gap) : `+${money(-gap)}`}
          tone={gap != null && gap > 0 ? 'negative' : undefined}
          sub={gap == null ? 'Set a target to compare' : gap > 0 ? 'Short of target' : 'Ahead of target'}
        />
      </KpiGrid>
      <div className="rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Year</TableHead>
              <TableHead className="text-right">Target</TableHead>
              <TableHead className="text-right">Forecast</TableHead>
              <TableHead className="text-right">% of target</TableHead>
              <TableHead className="text-right">Actual to date</TableHead>
              <TableHead className="text-right">Monthly target</TableHead>
              <TableHead className="w-40">
                <span className="sr-only">Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map(({ year, t, D }) => (
              <TableRow key={year} className={cn(year === cy && 'bg-muted/50')}>
                <TableCell className="font-medium">
                  <div className="flex items-center gap-2">
                    FY {year}
                    {year === cy && <Badge>Current</Badge>}
                  </div>
                </TableCell>
                <TableCell className="text-right tabular-nums">{t ? money(t) : <span className="text-muted-foreground">Not set</span>}</TableCell>
                <TableCell className="text-right tabular-nums">{money(D.fc)}</TableCell>
                <TableCell className={cn('text-right tabular-nums', t && D.fc < t && 'text-destructive')}>{pct(D.fc, t)}</TableCell>
                <TableCell className="text-right tabular-nums">{money(D.act)}</TableCell>
                <TableCell className="text-right tabular-nums">{t ? money(t / 12) : '–'}</TableCell>
                <TableCell>
                  <div className="flex justify-end gap-1">
                    {t ? (
                      <>
                        <Button variant="ghost" size="icon-sm" aria-label={`Edit FY ${year} target`} onClick={() => setDialog({ open: true, year })}>
                          <PencilIcon />
                        </Button>
                        <Button variant="ghost" size="icon-sm" aria-label={`Delete FY ${year} target`} onClick={() => remove(year)}>
                          <Trash2Icon />
                        </Button>
                      </>
                    ) : (
                      <Button variant="outline" size="sm" onClick={() => setDialog({ open: true, year })}>
                        Set target
                      </Button>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <TargetDialog
        open={dialog.open}
        onOpenChange={(open) => setDialog((d) => ({ ...d, open }))}
        year={dialog.year}
        defaultYear={firstWithout}
        targets={targets}
      />
      {confirmDialog}
    </div>
  )
}
