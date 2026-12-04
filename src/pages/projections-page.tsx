import { useMemo, useState } from 'react'
import { DownloadIcon, LockIcon, PencilIcon, PenLineIcon } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, ReferenceLine, XAxis, YAxis } from 'recharts'
import { toast } from 'sonner'

import { useConfirm } from '@/components/app/confirm-dialog'
import { FilterSelect } from '@/components/app/filter-select'
import { KpiCard, KpiGrid } from '@/components/app/kpi-card'
import { PageHeader } from '@/components/app/page-header'
import { PageError, PageLoading } from '@/components/app/page-state'
import { SearchInput } from '@/components/app/search-input'
import { YearSelect } from '@/components/app/year-select'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@/components/ui/chart'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { saveProjections } from '@/data/mutations'
import { useAppData } from '@/data/queries'
import { closedMonths } from '@/domain/calendar'
import { CURRENT_YEAR, MO, MONTH_INDEXES, full, kfmt, monthIndex, monthIso, money, num, pct, sum, uniqueSorted } from '@/domain/format'
import { accountOf, projTotals, targetOf, vals, yearList } from '@/domain/revenue'
import { downloadBook, stamp } from '@/lib/xlsx'
import { cn } from '@/lib/utils'
import { ProjectSheet } from '@/pages/project-sheet'
import { CellInput, PendingBar } from '@/pages/revenue/grid-parts'
import {
  cellKey,
  confirmedProjects,
  effectiveProjection,
  hasYearRevenue,
  isFiltered,
  matchesFilter,
  projectionChanges,
  projectionColumnTotals,
  projectionSaves,
  stageProjection,
  type ProjectionEdits,
} from '@/pages/revenue/revenue-grid'

const chartConfig = {
  projected: { label: 'Projected', color: 'var(--chart-2)' },
  actual: { label: 'Actual', color: 'var(--chart-1)' },
} satisfies ChartConfig

const STICKY = 'sticky left-0 z-10 bg-background'
const fmt = (v: number | null | undefined) => (v == null ? '' : full(v))
const signed = (v: number) => `${v > 0 ? '+' : ''}${full(v)}`
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

/** Monthly projections per confirmed project. Edits are staged and saved together as manual overrides. */
export function ProjectionsPage() {
  const data = useAppData()
  const { projects, idx, fi, targets, revenueRows } = data
  const [year, setYear] = useState(CURRENT_YEAR())
  const [q, setQ] = useState('')
  const [account, setAccount] = useState('')
  const [pm, setPm] = useState('')
  const [srManager, setSrManager] = useState('')
  const [mode, setMode] = useState<'enter' | 'compare'>('enter')
  const [detail, setDetail] = useState<'compact' | 'full'>('compact')
  const [showClosed, setShowClosed] = useState(false)
  const [edits, setEdits] = useState<ProjectionEdits>({})
  const [saving, setSaving] = useState(false)
  const [sheetId, setSheetId] = useState<string | null>(null)
  const [sheetOpen, setSheetOpen] = useState(false)
  const { confirm, dialog } = useConfirm()

  const confirmed = useMemo(() => confirmedProjects(projects), [projects])
  const list = useMemo(
    () =>
      confirmed.filter(
        (p) =>
          matchesFilter(p, { q, account, pm, srManager }) && (showClosed || p.status !== 'Closed' || hasYearRevenue(idx, p.id, year)),
      ),
    [confirmed, idx, year, q, account, pm, srManager, showClosed],
  )

  if (data.isLoading) return <PageLoading />
  if (data.error) return <PageError error={data.error} />

  const closed = closedMonths(fi, year)
  const filtered = isFiltered({ q, account, pm, srManager })
  const target = targetOf(targets, year)
  // The target is practice-wide, so it is only compared with unfiltered numbers.
  const t = filtered ? 0 : target
  const T = projTotals(idx, list, year, closed)
  const col = projectionColumnTotals(list, idx, year, closed, edits)
  const colTotal = sum(col)
  const changes = projectionChanges(edits, idx, year)
  const delta = sum(changes.map((c) => (c.next ?? 0) - (c.current ?? 0)))
  const byId = new Map(projects.map((p) => [p.id, p]))
  const details = detail === 'full'
  const extraCols = details ? 5 : 0

  const changeYear = (y: number) => {
    if (changes.length) {
      toast.error('Save or discard your changes first.')
      return
    }
    setYear(y)
  }

  const chart = MONTH_INDEXES.map((i) => ({
    month: MO[i],
    projected: Math.round(sum(list.map((p) => effectiveProjection(edits, idx, year, p.id, i)))),
    actual: closed[i] ? Math.round(T.A[i]) : null,
  }))

  const download = () =>
    downloadBook(`elevate-to-peak-projections-${year}-${stamp()}.xlsx`, [
      [
        `Projections ${year}`,
        [
          ['PS ID', 'Opportunity ID', 'Project', 'Customer', 'PM', 'Sr. manager', 'Type', ...MO.map((m) => `${m}-${String(year).slice(2)}`), 'Total'],
          ...list.map((p) => {
            const pr = vals(idx, p.id, year, 'proj')
            return [p.ps_id ?? '', p.opp_id ?? '', p.name, p.customer_name, p.pm_name ?? '', p.sr_manager_name ?? '', p.type, ...pr.map((v) => v ?? ''), sum(pr)]
          }),
        ],
      ],
    ])

  const save = async () => {
    const ok = await confirm({
      title: `Save ${plural(changes.length, 'projection change')}?`,
      description: 'Edits are saved as manual overrides; a cleared cell returns to the calculated value.',
      confirmLabel: 'Confirm and save',
      body: (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Project</TableHead>
              <TableHead>Month</TableHead>
              <TableHead className="text-right">Current</TableHead>
              <TableHead className="text-right">New</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {changes.map((c) => (
              <TableRow key={cellKey(c.projectId, c.i)}>
                <TableCell className="max-w-56 truncate">{byId.get(c.projectId)?.name}</TableCell>
                <TableCell>
                  {MO[c.i]} {year}
                </TableCell>
                <TableCell className="text-right tabular-nums">{c.current == null ? '–' : full(c.current)}</TableCell>
                <TableCell className="text-right font-medium tabular-nums">
                  {c.cleared ? `calculated ${c.next == null ? '–' : full(c.next)}` : full(c.next)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ),
    })
    if (!ok) return
    setSaving(true)
    let saved = 0
    try {
      for (const [projectId, months] of projectionSaves(changes, year)) {
        await saveProjections(projectId, months)
        saved += months.length
        setEdits((prev) => {
          const next = { ...prev }
          for (const m of months) delete next[cellKey(projectId, monthIndex(m.month))]
          return next
        })
      }
      toast.success(`Saved ${plural(saved, 'projection change')}`)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e))
    } finally {
      setSaving(false)
    }
  }


  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Projections"
        description="Monthly projected revenue per confirmed project, tracked against the target and compared with actuals of closed months."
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
          sub={!target ? 'Set it under Targets' : filtered ? 'Clear filters to compare' : `${pct(T.forecast, target)} forecast`}
        />
        <KpiCard label="Total projected" value={money(T.total)} sub="full year, effective projection" />
        <KpiCard
          label="Gap to target"
          value={t ? money(T.forecast - t) : '–'}
          tone={t && T.forecast < t ? 'negative' : undefined}
          sub={`forecast ${money(T.forecast)}`}
        />
        <KpiCard label="Actuals" value={money(T.actual)} sub={`${plural(T.months, 'month')} closed`} />
        <KpiCard
          label="Actual vs projected"
          value={T.projForActualMonths ? money(T.actualBoth - T.projForActualMonths) : '–'}
          tone={T.projForActualMonths && T.actualBoth < T.projForActualMonths ? 'negative' : undefined}
          sub="project-months with both values"
        />
      </KpiGrid>

      <Card>
        <CardHeader>
          <CardTitle>Monthly revenue FY {year}</CardTitle>
          <CardDescription>Effective projection per month, actuals of closed months{t ? ' and the monthly target' : ''}.</CardDescription>
        </CardHeader>
        <CardContent>
          <ChartContainer config={chartConfig} className="aspect-auto h-60 w-full">
            <BarChart data={chart}>
              <CartesianGrid vertical={false} />
              <XAxis dataKey="month" tickLine={false} axisLine={false} />
              <YAxis tickFormatter={kfmt} tickLine={false} axisLine={false} width={48} />
              <ChartTooltip content={<ChartTooltipContent />} />
              <ChartLegend content={<ChartLegendContent />} />
              <Bar dataKey="projected" fill="var(--color-projected)" radius={[3, 3, 0, 0]} />
              <Bar dataKey="actual" fill="var(--color-actual)" radius={[3, 3, 0, 0]} />
              {t > 0 && (
                <ReferenceLine
                  y={t / 12}
                  stroke="var(--chart-5)"
                  strokeDasharray="6 4"
                  label={{ value: `Monthly target ${money(t / 12)}`, position: 'insideTopRight', fontSize: 11, fill: 'var(--muted-foreground)' }}
                />
              )}
            </BarChart>
          </ChartContainer>
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center gap-2">
        <SearchInput value={q} onChange={setQ} placeholder="Search project, customer, PS ID" />
        <FilterSelect value={account} onChange={setAccount} allLabel="All customers" label="Customer" options={uniqueSorted(confirmed.map(accountOf))} />
        <FilterSelect value={pm} onChange={setPm} allLabel="All PMs" label="PM" options={uniqueSorted(confirmed.map((p) => p.pm_name))} />
        <FilterSelect
          value={srManager}
          onChange={setSrManager}
          allLabel="All Sr. managers"
          label="Sr. manager"
          options={uniqueSorted(confirmed.map((p) => p.sr_manager_name))}
        />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <ToggleGroup type="single" variant="outline" size="sm" value={mode} onValueChange={(v) => v && setMode(v as typeof mode)}>
          <ToggleGroupItem value="enter">Enter projections</ToggleGroupItem>
          <ToggleGroupItem value="compare">Compare with actuals</ToggleGroupItem>
        </ToggleGroup>
        <ToggleGroup type="single" variant="outline" size="sm" value={detail} onValueChange={(v) => v && setDetail(v as typeof detail)}>
          <ToggleGroupItem value="compact">Compact</ToggleGroupItem>
          <ToggleGroupItem value="full">All details</ToggleGroupItem>
        </ToggleGroup>
        <Label className="font-normal">
          <Checkbox checked={showClosed} onCheckedChange={(v) => setShowClosed(v === true)} />
          Show closed projects
        </Label>
        <p className="text-xs text-muted-foreground">
          {mode === 'enter'
            ? 'Edits are saved as manual overrides; clear a cell to return to the calculated value. Highlighted = unsaved.'
            : 'Months with an actual show it in bold, with the difference vs projection below.'}
        </p>
      </div>

      <div className="overflow-hidden rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className={cn(STICKY, 'min-w-56')}>Project</TableHead>
              {details && (
                <>
                  <TableHead>PS ID</TableHead>
                  <TableHead>Opp ID</TableHead>
                  <TableHead>PM</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead className="text-right">Resources</TableHead>
                </>
              )}
              {MONTH_INDEXES.map((i) => (
                <TableHead key={i} className="text-right">
                  <div className="leading-tight">{MO[i]}</div>
                  <div className="text-[10px] font-normal text-muted-foreground">{closed[i] ? 'actual' : 'projected'}</div>
                </TableHead>
              ))}
              <TableHead className="text-right">FY {year}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {list.length === 0 && (
              <TableRow>
                <TableCell colSpan={14 + extraCols} className="h-24 text-center text-muted-foreground">
                  No confirmed projects match the filters.
                </TableCell>
              </TableRow>
            )}
            {list.flatMap((p, n) => {
              const pr = vals(idx, p.id, year, 'proj')
              const ac = vals(idx, p.id, year, 'act')
              const rows = idx.get(p.id)
              const head = n === 0 || list[n - 1].customer_name !== p.customer_name
              const rowTotal = sum(MONTH_INDEXES.map((i) => effectiveProjection(edits, idx, year, p.id, i)))
              return [
                head && (
                  <TableRow key={`${p.customer_name}-head`} className="bg-muted/50 hover:bg-muted/50">
                    <TableCell className={cn(STICKY, 'bg-muted font-semibold')}>{p.customer_name}</TableCell>
                    <TableCell colSpan={13 + extraCols} />
                  </TableRow>
                ),
                <TableRow key={p.id}>
                  <TableCell className={cn(STICKY, 'max-w-72')}>
                    <div className="flex items-center gap-1.5">
                      <Button variant="ghost" size="icon-xs" onClick={() => {
                          setSheetId(p.id)
                          setSheetOpen(true)
                        }} aria-label={`Edit ${p.name}`}>
                        <PencilIcon />
                      </Button>
                      <div className="min-w-0">
                        <div className="truncate font-medium">{p.name}</div>
                        <div className="truncate text-xs text-muted-foreground">
                          {details ? p.customer_name : [p.ps_id || 'no PS ID', p.pm_name, p.type].filter(Boolean).join(' · ')}
                        </div>
                      </div>
                    </div>
                  </TableCell>
                  {details && (
                    <>
                      <TableCell className="font-mono text-xs">{p.ps_id || '–'}</TableCell>
                      <TableCell className="font-mono text-xs">{p.opp_id || '–'}</TableCell>
                      <TableCell>{p.pm_name || '–'}</TableCell>
                      <TableCell>{p.type}</TableCell>
                      <TableCell className="text-right tabular-nums">{p.resources_effective ?? p.resources ?? '–'}</TableCell>
                    </>
                  )}
                  {MONTH_INDEXES.map((i) => {
                    const a = ac[i]
                    if (a != null) {
                      const diff = pr[i] == null ? null : a - pr[i]!
                      return (
                        <TableCell key={i} className="p-1 text-right tabular-nums">
                          {mode === 'compare' ? (
                            <div className="flex flex-col items-end leading-tight">
                              <span className="font-semibold">{full(a)}</span>
                              <span className={cn('text-[11px]', diff != null && diff < 0 ? 'text-destructive' : 'text-muted-foreground')}>
                                {diff == null ? 'no projection' : signed(diff)}
                              </span>
                            </div>
                          ) : (
                            <div className="flex flex-col items-end leading-tight">
                              <span>{pr[i] == null ? '–' : full(pr[i])}</span>
                              <span className="flex items-center gap-0.5 text-[11px] text-muted-foreground">
                                <LockIcon className="size-3" />
                                actual {full(a)}
                              </span>
                            </div>
                          )}
                        </TableCell>
                      )
                    }
                    const key = cellKey(p.id, i)
                    const staged = key in edits
                    const r = rows?.get(monthIso(year, i))
                    const override = !staged && r?.projected_override != null
                    return (
                      <TableCell key={i} className="p-1">
                        <div className="relative w-24">
                          <CellInput
                            value={fmt(effectiveProjection(edits, idx, year, p.id, i))}
                            staged={staged}
                            label={`${p.name} ${MO[i]} ${year}`}
                            onCommit={(text) => setEdits((prev) => stageProjection(prev, idx, year, p.id, i, num(text)))}
                            className={cn(override && 'pl-5')}
                          />
                          {override && (
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <span className="absolute top-1/2 left-1.5 -translate-y-1/2 text-muted-foreground">
                                  <PenLineIcon className="size-3" />
                                </span>
                              </TooltipTrigger>
                              <TooltipContent>Manual override · calculated {r?.projected == null ? '–' : full(r.projected)}</TooltipContent>
                            </Tooltip>
                          )}
                        </div>
                      </TableCell>
                    )
                  })}
                  <TableCell className="text-right font-medium tabular-nums">{money(rowTotal)}</TableCell>
                </TableRow>,
              ]
            })}
          </TableBody>
          <TableFooter>
            <TableRow>
              <TableCell className={cn(STICKY, 'bg-muted')}>Total · {plural(list.length, 'project')}</TableCell>
              {details && <TableCell colSpan={5} />}
              {col.map((v, i) => (
                <TableCell key={i} className="text-right tabular-nums">
                  {money(v)}
                </TableCell>
              ))}
              <TableCell className="text-right tabular-nums">{money(colTotal)}</TableCell>
            </TableRow>
            <TableRow>
              <TableCell className={cn(STICKY, 'bg-muted')}>Monthly target</TableCell>
              {details && <TableCell colSpan={5} />}
              {MONTH_INDEXES.map((i) => (
                <TableCell key={i} className="text-right tabular-nums">
                  {t ? money(t / 12) : '–'}
                </TableCell>
              ))}
              <TableCell className="text-right tabular-nums">{t ? money(t) : '–'}</TableCell>
            </TableRow>
            <TableRow>
              <TableCell className={cn(STICKY, 'bg-muted')}>Difference vs target</TableCell>
              {details && <TableCell colSpan={5} />}
              {col.map((v, i) => (
                <TableCell key={i} className={cn('text-right tabular-nums', t > 0 && v < t / 12 && 'text-destructive')}>
                  {t ? money(v - t / 12) : ''}
                </TableCell>
              ))}
              <TableCell className={cn('text-right tabular-nums', t > 0 && colTotal < t && 'text-destructive')}>{t ? money(colTotal - t) : ''}</TableCell>
            </TableRow>
          </TableFooter>
        </Table>
      </div>

      {changes.length > 0 && (
        <PendingBar onDiscard={() => setEdits({})} onSave={save} saving={saving}>
          <span className="font-medium">{plural(changes.length, 'unsaved change')}</span>
          <span className="text-muted-foreground">
            {' · '}
            {delta > 0 ? '+' : ''}
            {money(delta)} on FY {year}
          </span>
        </PendingBar>
      )}

      {dialog}
      <ProjectSheet projectId={sheetId} open={sheetOpen} onOpenChange={setSheetOpen} />
    </div>
  )
}
