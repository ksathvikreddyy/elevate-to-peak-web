import { useMemo, useState, type ReactNode } from 'react'
import { DownloadIcon, LockIcon, LockOpenIcon, MoreHorizontalIcon, PencilIcon, PercentIcon, TriangleAlertIcon } from 'lucide-react'
import { toast } from 'sonner'

import { useConfirm } from '@/components/app/confirm-dialog'
import { FilterSelect } from '@/components/app/filter-select'
import { KpiCard, KpiGrid } from '@/components/app/kpi-card'
import { PageHeader } from '@/components/app/page-header'
import { PageError, PageLoading } from '@/components/app/page-state'
import { SearchInput } from '@/components/app/search-input'
import { YearSelect } from '@/components/app/year-select'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Toggle } from '@/components/ui/toggle'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { saveActuals, setMonthClosed } from '@/data/mutations'
import { useAppData } from '@/data/queries'
import { closedMonths } from '@/domain/calendar'
import { CURRENT_YEAR, MO, MONTH_INDEXES, full, monthIso, money, num, pct, pct1, sum, uniqueSorted } from '@/domain/format'
import { accountOf, gpWeighted, projTotals, targetOf, vals, yearList } from '@/domain/revenue'
import { downloadBook, pctCell, stamp } from '@/lib/xlsx'
import { cn } from '@/lib/utils'
import { CellInput, PendingBar } from '@/pages/revenue/grid-parts'
import {
  ACTUAL_STATUS_LABELS,
  actualChanges,
  actualMonths,
  actualStatus,
  actualValue,
  cellKey,
  closeWarning,
  confirmedProjects,
  gpBand,
  hasYearRevenue,
  isFiltered,
  matchesFilter,
  stageActual,
  type ActualEdits,
  type ActualStatusKey,
} from '@/pages/revenue/revenue-grid'

const STICKY = 'sticky left-0 z-10 bg-background'
const STATUS_FILTERS: ActualStatusKey[] = ['below', 'above', 'ontrack', 'noproj', 'missing']
const STATUS_VARIANT: Record<ActualStatusKey, 'default' | 'secondary' | 'destructive' | 'outline' | 'ghost'> = {
  ontrack: 'secondary',
  above: 'default',
  below: 'destructive',
  noproj: 'outline',
  missing: 'outline',
  none: 'ghost',
}
const GP_CLASS = { ok: '', watch: 'text-muted-foreground', low: 'text-destructive', none: 'text-muted-foreground' }

const fmt = (v: number | null | undefined) => (v == null ? '' : full(v))
const gpText = (g: number | null) => (g == null ? '' : `${Math.round(g * 1000) / 10}%`)
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

/** Monthly actual revenue and GP% per confirmed project, month close, and comparison with projections. */
export function ActualsPage() {
  const data = useAppData()
  const { projects, idx, fi, targets, revenueRows } = data
  const [year, setYear] = useState(CURRENT_YEAR())
  const [view, setView] = useState<'actuals' | 'compare'>('actuals')
  const [showGp, setShowGp] = useState(false)
  const [editing, setEditing] = useState(false)
  const [q, setQ] = useState('')
  const [account, setAccount] = useState('')
  const [pm, setPm] = useState('')
  const [only, setOnly] = useState<ActualStatusKey | 'all'>('all')
  const [edits, setEdits] = useState<ActualEdits>({})
  const [saving, setSaving] = useState(false)
  const { confirm, dialog } = useConfirm()

  const confirmed = useMemo(() => confirmedProjects(projects), [projects])

  if (data.isLoading) return <PageLoading />
  if (data.error) return <PageError error={data.error} />

  const closed = closedMonths(fi, year)
  const closedIdx = MONTH_INDEXES.filter((i) => closed[i])
  const nClosed = closedIdx.length
  const filter = { q, account, pm }
  const filtered = isFiltered(filter)
  // While editing, projects without revenue this year are listed too so their first actual can be entered.
  const base = confirmed.filter(
    (p) => matchesFilter(p, filter) && (hasYearRevenue(idx, p.id, year) || (editing && p.status !== 'Closed')),
  )
  const statuses = new Map(base.map((p) => [p.id, actualStatus(idx, p.id, year, closed)]))
  const count = (k: ActualStatusKey) => base.filter((p) => statuses.get(p.id)?.k === k).length
  const list = view === 'compare' && only !== 'all' ? base.filter((p) => statuses.get(p.id)?.k === only) : base
  const months = actualMonths(closed, editing)
  const target = targetOf(targets, year)
  // The target is practice-wide, so it is only compared with unfiltered numbers.
  const t = filtered ? 0 : target
  const T = projTotals(idx, base, year, closed)
  const all = projTotals(idx, confirmed, year, closed)
  const monthHasActual = MONTH_INDEXES.map((i) => confirmed.some((p) => idx.get(p.id)?.get(monthIso(year, i))?.actual != null))
  const changes = actualChanges(edits, idx, year)
  const byId = new Map(projects.map((p) => [p.id, p]))
  const compare = view === 'compare'
  const gpCol = showGp && !compare
  const actualOf = (projectId: string, i: number) => actualValue(edits, idx, year, projectId, i).actual
  const toDate = (projectId: string) => sum(closedIdx.map((i) => actualOf(projectId, i)))

  const guard = () => {
    if (!changes.length) return true
    toast.error('Save or discard your changes first.')
    return false
  }
  const changeYear = (y: number) => guard() && setYear(y)
  const changeView = (v: string) => {
    if (!v || !guard()) return
    setView(v as typeof view)
    setOnly('all')
    setEditing(false)
  }
  const toggleEditing = (on: boolean) => {
    if (!on && !guard()) return
    setEditing(on)
  }

  const warningFor = (i: number, hasActual: boolean, actual: number, projected: number): ReactNode => {
    const w = closeWarning(hasActual, actual, projected)
    if (!w) return null
    return (
      <Alert variant="destructive">
        <TriangleAlertIcon />
        <AlertTitle>{w === 'no-actuals' ? `No actuals for ${MO[i]} ${year}` : `${MO[i]} ${year} looks incomplete`}</AlertTitle>
        <AlertDescription>
          {w === 'no-actuals'
            ? 'No actuals have been entered for this month, so closing it counts the month as $0.'
            : `Actuals are ${money(actual)}, only ${pct(actual, projected)} of the ${money(projected)} projected. Enter all actuals first to keep the forecast right.`}
        </AlertDescription>
      </Alert>
    )
  }
  const closeExplained =
    'Closing makes the actuals count instead of projections for the month in the forecast, the dashboard and reports. You can reopen it later.'

  const toggleMonth = async (i: number) => {
    const label = `${MO[i]} ${year}`
    const closing = !closed[i]
    const ok = await confirm(
      closing
        ? {
            title: `Close ${label}?`,
            description: closeExplained,
            body: warningFor(i, monthHasActual[i], all.A[i], all.P[i]),
            confirmLabel: 'Close month',
          }
        : {
            title: `Reopen ${label}?`,
            description: 'Projections count again for this month until it is closed again. Entered actuals are kept.',
            confirmLabel: 'Reopen month',
          },
    )
    if (!ok) return
    try {
      await setMonthClosed(monthIso(year, i), closing)
      toast.success(closing ? `${label} closed` : `${label} reopened`)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e))
    }
  }

  const save = async () => {
    const ok = await confirm({
      title: `Save ${plural(changes.length, 'actual change')}?`,
      confirmLabel: 'Confirm and save',
      body: (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Project</TableHead>
              <TableHead>Month</TableHead>
              <TableHead className="text-right">Actual</TableHead>
              <TableHead className="text-right">GP %</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {changes.map((c) => (
              <TableRow key={cellKey(c.project_id, c.i)}>
                <TableCell className="max-w-48 truncate">{byId.get(c.project_id)?.name}</TableCell>
                <TableCell>
                  {MO[c.i]} {year}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {c.actual === c.currentActual ? (
                    fmt(c.actual) || '–'
                  ) : (
                    <>
                      <span className="text-muted-foreground">{fmt(c.currentActual) || '–'} → </span>
                      <span className="font-medium">{c.actual == null ? 'cleared' : full(c.actual)}</span>
                    </>
                  )}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {c.gp_pct === c.currentGp ? (
                    pct1(c.gp_pct)
                  ) : (
                    <>
                      <span className="text-muted-foreground">{pct1(c.currentGp)} → </span>
                      <span className="font-medium">{c.gp_pct == null ? 'cleared' : pct1(c.gp_pct)}</span>
                    </>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ),
    })
    if (!ok) return
    setSaving(true)
    try {
      await saveActuals(changes.map(({ project_id, month, actual, gp_pct }) => ({ project_id, month, actual, gp_pct })))
      toast.success(`Saved ${plural(changes.length, 'actual change')}`)
      setEdits({})
      setEditing(false)
      const open = [...new Set(changes.map((c) => c.i))].filter((i) => !closed[i]).sort((a, b) => a - b)
      if (!open.length) return
      const after = (i: number) => confirmed.map((p) => actualValue(edits, idx, year, p.id, i).actual)
      const closeNow = await confirm({
        title: `Close ${open.map((i) => MO[i]).join(', ')} ${year}?`,
        description: `You saved actuals for ${open.length === 1 ? 'a month that is' : 'months that are'} still open. ${closeExplained}`,
        body: (
          <div className="flex flex-col gap-2">
            {open.map((i) => {
              const a = after(i)
              return <div key={i}>{warningFor(i, a.some((v) => v != null), sum(a), all.P[i])}</div>
            })}
          </div>
        ),
        confirmLabel: open.length === 1 ? 'Close month' : 'Close months',
      })
      if (!closeNow) return
      for (const i of open) await setMonthClosed(monthIso(year, i), true)
      toast.success(`${open.map((i) => MO[i]).join(', ')} ${year} closed`)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e))
    } finally {
      setSaving(false)
    }
  }

  const download = () =>
    downloadBook(`elevate-to-peak-actuals-${year}-${stamp()}.xlsx`, [
      [
        `Actuals ${year}`,
        [
          ['PS ID', 'Project', 'Customer', 'PM', ...MO.flatMap((m) => [`${m} projected`, `${m} actual`, `${m} GP%`]), 'Actual to date'],
          ...base.map((p) => {
            const pr = vals(idx, p.id, year, 'proj')
            const ac = vals(idx, p.id, year, 'act')
            const gp = vals(idx, p.id, year, 'gp')
            return [
              p.ps_id ?? '',
              p.name,
              p.customer_name,
              p.pm_name ?? '',
              ...MONTH_INDEXES.flatMap((i) => [pr[i] ?? '', ac[i] ?? '', pctCell(gp[i])]),
              sum(closedIdx.map((i) => ac[i])),
            ]
          }),
        ],
      ],
    ])

  const compareDiff = sum(list.map((p) => (statuses.get(p.id)?.A ?? 0) - (statuses.get(p.id)?.P ?? 0)))
  const showEmpty = nClosed === 0 && !editing
  const extraCols = 1 + (gpCol ? 1 : 0) + (compare ? 3 : 0)

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Actuals"
        description="Final revenue and GP% per project and month, month close by Finance, and comparison with projections."
        actions={
          <>
            <YearSelect value={year} years={yearList(revenueRows, targets)} onChange={changeYear} />
            <Button variant="outline" onClick={download}>
              <DownloadIcon />
              Download
            </Button>
          </>
        }
      />

      <KpiGrid>
        <KpiCard
          highlight
          label={`Target FY ${year}`}
          value={target ? money(target) : 'Not set'}
          sub={!target ? 'Set it under Targets' : filtered ? 'Clear filters to compare' : `${pct(T.actual, target)} achieved`}
        />
        <KpiCard label="Actual revenue to date" value={money(T.actual)} sub={`${nClosed} of 12 months closed`} />
        <KpiCard
          label="Actual vs projected"
          value={T.projForActualMonths ? money(T.actualBoth - T.projForActualMonths) : '–'}
          tone={T.projForActualMonths && T.actualBoth < T.projForActualMonths ? 'negative' : undefined}
          sub="project-months with both values"
        />
        <KpiCard label="Forecast for the year" value={money(T.forecast)} sub="actual + still projected" />
        <KpiCard label="GP% YTD" value={pct1(gpWeighted(idx, base, year, closedIdx))} sub="weighted by revenue, closed months" />
      </KpiGrid>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6 2xl:grid-cols-12">
        {MONTH_INDEXES.map((i) => (
          <Card key={i} size="sm" className={cn(closed[i] && 'bg-muted/50')}>
            <CardHeader>
              <CardDescription>{MO[i]}</CardDescription>
              <CardTitle className={cn('tabular-nums', !closed[i] && 'text-muted-foreground')}>
                {closed[i] || monthHasActual[i] ? money(all.A[i]) : 'open'}
              </CardTitle>
              <CardAction>
                <DropdownMenu modal={false}>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon-xs" aria-label={`${MO[i]} ${year} actions`}>
                      <MoreHorizontalIcon />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-auto">
                    <DropdownMenuItem onSelect={() => void toggleMonth(i)}>
                      {closed[i] ? <LockOpenIcon /> : <LockIcon />}
                      {closed[i] ? 'Reopen month' : 'Close month'}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </CardAction>
              <Badge variant={closed[i] ? 'secondary' : 'outline'}>{closed[i] ? 'Closed' : 'Open'}</Badge>
            </CardHeader>
          </Card>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <SearchInput value={q} onChange={setQ} placeholder="Search project, customer, PS ID" />
        <FilterSelect value={account} onChange={setAccount} allLabel="All customers" label="Customer" options={uniqueSorted(confirmed.map(accountOf))} />
        <FilterSelect value={pm} onChange={setPm} allLabel="All PMs" label="PM" options={uniqueSorted(confirmed.map((p) => p.pm_name))} />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <ToggleGroup type="single" variant="outline" size="sm" value={view} onValueChange={changeView}>
          <ToggleGroupItem value="actuals">Actuals by month</ToggleGroupItem>
          <ToggleGroupItem value="compare">Compare with projections</ToggleGroupItem>
        </ToggleGroup>
        {compare ? (
          <ToggleGroup
            type="single"
            variant="outline"
            size="sm"
            value={only}
            onValueChange={(v) => setOnly((v || 'all') as typeof only)}
            className="flex-wrap"
          >
            <ToggleGroupItem value="all">All ({base.length})</ToggleGroupItem>
            {STATUS_FILTERS.map((k) => (
              <ToggleGroupItem key={k} value={k}>
                {ACTUAL_STATUS_LABELS[k]} ({count(k)})
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        ) : (
          <>
            <Toggle variant="outline" size="sm" pressed={showGp} onPressedChange={setShowGp}>
              <PercentIcon />
              Show GP%
            </Toggle>
            <Toggle variant="outline" size="sm" pressed={editing} onPressedChange={toggleEditing}>
              <PencilIcon />
              Edit actuals
            </Toggle>
            {editing && (
              <p className="text-xs text-muted-foreground">
                Edit cells (highlighted = unsaved), then Review &amp; save.{showGp ? ' Enter GP as a percentage, e.g. 42.5.' : ''}
              </p>
            )}
          </>
        )}
      </div>

      {compare && nClosed > 0 && !base.some((p) => statuses.get(p.id)?.P) && (
        <Alert>
          <TriangleAlertIcon />
          <AlertDescription>No projections were recorded for the closed months, so there is nothing to compare yet.</AlertDescription>
        </Alert>
      )}

      {showEmpty ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <LockIcon />
            </EmptyMedia>
            <EmptyTitle>No closed months in FY {year}</EmptyTitle>
            <EmptyDescription>
              Finance closes months on this page: enter the actuals with Edit actuals, then close the month in the strip above. Until a
              month is closed, its projections count in the forecast.
              {monthHasActual.some(Boolean) && ' Some actuals are already entered for open months.'}
            </EmptyDescription>
          </EmptyHeader>
          {!compare && (
            <EmptyContent>
              <Button onClick={() => setEditing(true)}>
                <PencilIcon />
                Edit actuals
              </Button>
            </EmptyContent>
          )}
        </Empty>
      ) : (
        <div className="overflow-hidden rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className={cn(STICKY, 'min-w-56')}>Project</TableHead>
                {months.map((i) => (
                  <TableHead key={i} className="text-right">
                    <div className="leading-tight">{MO[i]}</div>
                    <div className="text-[10px] font-normal text-muted-foreground">{closed[i] ? 'actual' : 'new month'}</div>
                  </TableHead>
                ))}
                <TableHead className="text-right">
                  <div className="leading-tight">Actual</div>
                  <div className="text-[10px] font-normal text-muted-foreground">to date</div>
                </TableHead>
                {gpCol && (
                  <TableHead className="text-right">
                    <div className="leading-tight">GP %</div>
                    <div className="text-[10px] font-normal text-muted-foreground">to date</div>
                  </TableHead>
                )}
                {compare && (
                  <>
                    <TableHead className="text-right">
                      <div className="leading-tight">Projected</div>
                      <div className="text-[10px] font-normal text-muted-foreground">same months</div>
                    </TableHead>
                    <TableHead className="text-right">Difference</TableHead>
                    <TableHead>Status</TableHead>
                  </>
                )}
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.length === 0 && (
                <TableRow>
                  <TableCell colSpan={1 + months.length + extraCols} className="h-24 text-center text-muted-foreground">
                    No projects match the filters.
                  </TableCell>
                </TableRow>
              )}
              {list.flatMap((p, n) => {
                const pr = vals(idx, p.id, year, 'proj')
                const ac = vals(idx, p.id, year, 'act')
                const gp = vals(idx, p.id, year, 'gp')
                const st = statuses.get(p.id)!
                const head = n === 0 || list[n - 1].customer_name !== p.customer_name
                const g = gpCol ? gpWeighted(idx, [p], year, closedIdx) : null
                return [
                  head && (
                    <TableRow key={`${p.customer_name}-head`} className="bg-muted/50 hover:bg-muted/50">
                      <TableCell className={cn(STICKY, 'bg-muted font-semibold')}>{p.customer_name}</TableCell>
                      <TableCell colSpan={months.length + extraCols} />
                    </TableRow>
                  ),
                  <TableRow key={p.id}>
                    <TableCell className={cn(STICKY, 'max-w-72')}>
                      <div className="truncate font-medium">{p.name}</div>
                      <div className="truncate text-xs text-muted-foreground">
                        {[p.ps_id || 'no PS ID', p.pm_name, p.type].filter(Boolean).join(' · ')}
                      </div>
                    </TableCell>
                    {months.map((i) => {
                      if (editing) {
                        const key = cellKey(p.id, i)
                        const e = edits[key]
                        const v = actualValue(edits, idx, year, p.id, i)
                        return (
                          <TableCell key={i} className="p-1">
                            <div className="flex w-24 flex-col gap-0.5">
                              <CellInput
                                value={fmt(v.actual)}
                                staged={!!e && 'actual' in e}
                                label={`${p.name} ${MO[i]} ${year} actual`}
                                onCommit={(text) => setEdits((prev) => stageActual(prev, idx, year, p.id, i, 'actual', num(text)))}
                              />
                              {showGp && (
                                <CellInput
                                  value={gpText(v.gp)}
                                  staged={!!e && 'gp' in e}
                                  placeholder="GP %"
                                  label={`${p.name} ${MO[i]} ${year} GP %`}
                                  onCommit={(text) => {
                                    const n = num(text)
                                    setEdits((prev) => stageActual(prev, idx, year, p.id, i, 'gp', n == null ? null : n / 100))
                                  }}
                                  className="h-6 text-[11px] md:text-[11px]"
                                />
                              )}
                            </div>
                          </TableCell>
                        )
                      }
                      if (compare) {
                        const diff = pr[i] == null ? null : (ac[i] ?? 0) - pr[i]!
                        return (
                          <TableCell key={i} className="text-right tabular-nums">
                            <div className="flex flex-col items-end leading-tight">
                              <span className="font-semibold">{ac[i] == null ? '–' : full(ac[i])}</span>
                              <span className="text-[11px] text-muted-foreground">
                                {diff == null ? (
                                  'not projected'
                                ) : (
                                  <>
                                    P {full(pr[i])} ·{' '}
                                    <span className={cn(diff < 0 && 'text-destructive')}>
                                      {diff > 0 ? '+' : ''}
                                      {full(diff)}
                                    </span>
                                  </>
                                )}
                              </span>
                            </div>
                          </TableCell>
                        )
                      }
                      return (
                        <TableCell key={i} className="text-right tabular-nums">
                          <div className="flex flex-col items-end leading-tight">
                            {ac[i] == null ? <span className="text-muted-foreground">–</span> : <span>{full(ac[i])}</span>}
                            {showGp && ac[i] != null && (
                              <span className={cn('text-[11px]', GP_CLASS[gpBand(gp[i])])}>GP {pct1(gp[i])}</span>
                            )}
                          </div>
                        </TableCell>
                      )
                    })}
                    <TableCell className="text-right font-medium tabular-nums">{money(toDate(p.id))}</TableCell>
                    {gpCol && <TableCell className={cn('text-right tabular-nums', GP_CLASS[gpBand(g)])}>{pct1(g)}</TableCell>}
                    {compare && (
                      <>
                        <TableCell className="text-right tabular-nums">{st.P ? money(st.P) : '–'}</TableCell>
                        <TableCell className={cn('text-right tabular-nums', st.A < st.P && 'text-destructive')}>
                          {st.P || st.A ? money(st.A - st.P) : '–'}
                        </TableCell>
                        <TableCell>
                          <Badge variant={STATUS_VARIANT[st.k]}>
                            {ACTUAL_STATUS_LABELS[st.k]}
                            {st.pct != null && (st.k === 'above' || st.k === 'below') && ` ${(st.pct * 100).toFixed(1)}%`}
                          </Badge>
                        </TableCell>
                      </>
                    )}
                  </TableRow>,
                ]
              })}
            </TableBody>
            <TableFooter>
              <TableRow>
                <TableCell className={cn(STICKY, 'bg-muted')}>Total · {plural(list.length, 'project')}</TableCell>
                {months.map((i) => (
                  <TableCell key={i} className="text-right tabular-nums">
                    {money(sum(list.map((p) => actualOf(p.id, i))))}
                  </TableCell>
                ))}
                <TableCell className="text-right tabular-nums">{money(sum(list.map((p) => toDate(p.id))))}</TableCell>
                {gpCol && <TableCell className="text-right tabular-nums">{pct1(gpWeighted(idx, list, year, closedIdx))}</TableCell>}
                {compare && (
                  <>
                    <TableCell className="text-right tabular-nums">{money(sum(list.map((p) => statuses.get(p.id)?.P)))}</TableCell>
                    <TableCell className={cn('text-right tabular-nums', compareDiff < 0 && 'text-destructive')}>{money(compareDiff)}</TableCell>
                    <TableCell />
                  </>
                )}
              </TableRow>
              <TableRow>
                <TableCell className={cn(STICKY, 'bg-muted')}>vs monthly target</TableCell>
                {months.map((i) => {
                  const v = sum(list.map((p) => actualOf(p.id, i))) - t / 12
                  return (
                    <TableCell key={i} className={cn('text-right tabular-nums', v < 0 && 'text-destructive')}>
                      {closed[i] && t ? money(v) : ''}
                    </TableCell>
                  )
                })}
                <TableCell colSpan={extraCols} />
              </TableRow>
            </TableFooter>
          </Table>
        </div>
      )}

      {changes.length > 0 && (
        <PendingBar onDiscard={() => setEdits({})} onSave={save} saving={saving}>
          <span className="font-medium">{plural(changes.length, 'unsaved actual change')}</span>
        </PendingBar>
      )}

      {dialog}
    </div>
  )
}
