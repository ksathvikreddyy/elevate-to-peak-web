import { useMemo, useState } from 'react'
import { DownloadIcon, FunnelIcon, PlusIcon } from 'lucide-react'
import { toast } from 'sonner'

import { useConfirm } from '@/components/app/confirm-dialog'
import { FilterSelect } from '@/components/app/filter-select'
import { KpiCard, KpiGrid } from '@/components/app/kpi-card'
import { PageHeader } from '@/components/app/page-header'
import { PageError, PageLoading } from '@/components/app/page-state'
import { YearSelect } from '@/components/app/year-select'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { Item, ItemActions, ItemContent, ItemDescription, ItemTitle } from '@/components/ui/item'
import { Progress } from '@/components/ui/progress'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { updateProject } from '@/data/mutations'
import { useAppData, useRoles } from '@/data/queries'
import { closedMonths } from '@/domain/calendar'
import { CURRENT_YEAR, MO, TODAY, fmtDate, monthIndex, money, pct, uniqueSorted } from '@/domain/format'
import { roleSpan } from '@/domain/projections'
import { accountOf, targetOf, yearList } from '@/domain/revenue'
import { OPEN_STAGES, STAGES, defaultProb, type PipelineStage, type Project } from '@/domain/types'
import { downloadBook, stamp } from '@/lib/xlsx'
import { ProjectSheet } from '@/pages/project-sheet'
import { rolesFromDb } from '@/pages/projects/form'
import { byAccount, pipelineOutlook, probOf, rowOf, stageOf, stageTotals } from '@/pages/projects/pipeline'
import { PipelineChart } from '@/pages/projects/pipeline-chart'

export function PipelinePage() {
  const { isLoading, error, projects, revenueRows, idx, fi, targets } = useAppData()
  const roles = useRoles()
  const [year, setYear] = useState(CURRENT_YEAR)
  const [stage, setStage] = useState('')
  const [account, setAccount] = useState('')
  const [srManager, setSrManager] = useState('')
  const [sheetId, setSheetId] = useState<string | null>(null)
  const [sheetOpen, setSheetOpen] = useState(false)
  const { confirm, dialog } = useConfirm()

  const closed = useMemo(() => closedMonths(fi, year), [fi, year])
  const o = useMemo(() => pipelineOutlook(projects, idx, closed, year), [projects, idx, closed, year])
  // The customer chart ignores the customer filter so another customer can be picked from it.
  const forAccounts = useMemo(
    () => o.pipe.filter((p) => (!stage || stageOf(p) === stage) && (!srManager || p.sr_manager_name === srManager)),
    [o, stage, srManager],
  )
  const list = useMemo(
    () => forAccounts.filter((p) => !account || accountOf(p) === account).sort((a, b) => rowOf(o, b.id).rem - rowOf(o, a.id).rem),
    [forAccounts, account, o],
  )
  const accounts = useMemo(() => byAccount(forAccounts, o), [forAccounts, o])

  if (isLoading) return <PageLoading />
  if (error) return <PageError error={error} />

  const target = targetOf(targets, year)
  const cy = CURRENT_YEAR()
  const m = monthIndex(TODAY())
  const both = o.fyC + o.fyP
  const accMax = Math.max(1, ...accounts.map((a) => Math.max(a.rem, a.nx)))
  const spanOf = (p: Project) =>
    roleSpan(rolesFromDb(roles.data?.get(p.id))) ?? { start: p.start_date ?? '', end: p.end_date ?? '' }

  const openSheet = (id: string | null) => {
    setSheetId(id)
    setSheetOpen(true)
  }

  const changeStage = async (p: Project, next: PipelineStage) => {
    const r = rowOf(o, p.id)
    const open = OPEN_STAGES.some((s) => s.stage === next)
    const ok = await confirm(
      next === 'Won'
        ? {
            title: 'Mark as won?',
            description: `${p.name} moves from Pipeline to Confirmed; its projections (${money(r.rem)} in ${year}, ${money(r.nx)} in ${year + 1}) start counting.`,
            confirmLabel: 'Confirm win',
          }
        : next === 'Wash'
          ? {
              title: 'Mark as wash?',
              description: `${p.name} is removed from the pipeline and closed; its projections stop counting.`,
              confirmLabel: 'Confirm wash',
              destructive: true,
            }
          : {
              title: 'Change stage?',
              description: `Move ${p.name} from ${stageOf(p)} to ${next}? The win probability becomes ${defaultProb(next)}%.`,
              confirmLabel: 'Change stage',
            },
    )
    if (!ok) return
    try {
      await updateProject(p.id, open ? { stage: next, win_prob: defaultProb(next) } : { stage: next })
      toast.success(`${p.name}: ${next}`)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e))
    }
  }

  const download = () =>
    downloadBook(`elevate-to-peak-pipeline-${year}-${stamp()}.xlsx`, [
      [
        'Opportunities',
        [
          [
            'Customer', 'Account', 'Opportunity', 'Opp ID', 'Stage', 'Win %', 'Value (USD)', 'Expected close', 'Sr. manager', 'PM',
            'Start', 'End', `Total ${year}`, `Weighted ${year}`, `Total ${year + 1}`,
          ],
          ...list.map((p) => {
            const r = rowOf(o, p.id)
            const span = spanOf(p)
            return [
              p.customer_name, accountOf(p), p.name, p.opp_id ?? '', stageOf(p), probOf(p), p.value ?? '', p.close_date ?? '',
              p.sr_manager_name ?? '', p.pm_name ?? '', span.start, span.end, Math.round(r.rem), Math.round(r.weighted), Math.round(r.nx),
            ]
          }),
        ],
      ],
      [
        'Outlook',
        [
          ['Month', 'Closed', 'Confirmed', 'Pipeline', 'Weighted pipeline', 'Confirmed + pipeline', 'Monthly target'],
          ...MO.map((mo, i) => [
            `${mo} ${year}`, closed[i] ? 'Yes' : '', Math.round(o.C[i]), Math.round(o.P[i]), Math.round(o.W[i]),
            Math.round(o.C[i] + o.P[i]), target ? Math.round(target / 12) : '',
          ]),
        ],
      ],
    ])

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Pipeline"
        description="Opportunities not yet won, with their projections, alongside confirmed revenue."
        actions={
          <>
            <YearSelect value={year} years={yearList(revenueRows, targets)} onChange={setYear} />
            <Button variant="outline" onClick={download}>
              <DownloadIcon />
              Download
            </Button>
            <Button onClick={() => openSheet(null)}>
              <PlusIcon />
              Add pipeline opportunity
            </Button>
          </>
        }
      />

      <KpiGrid className="xl:grid-cols-6">
        <KpiCard
          highlight
          label={`Target FY ${year}`}
          value={target ? money(target) : 'Not set'}
          sub={target ? `${pct(o.fyC, target)} confirmed · ${pct(both, target)} with pipeline` : 'Set it on the Projects page'}
        />
        <KpiCard label="Confirmed FY" value={money(o.fyC)} sub="actuals + confirmed projections" />
        <KpiCard label="Pipeline FY" value={money(o.fyP)} sub={`${o.pipe.length} opportunit${o.pipe.length === 1 ? 'y' : 'ies'}`} />
        <KpiCard label="Weighted pipeline" value={money(o.fyW)} sub="by win probability" />
        <KpiCard
          label="Confirmed + pipeline"
          value={money(both)}
          tone={target && both < target ? 'negative' : undefined}
          sub={target ? `${both - target >= 0 ? '+' : ''}${money(both - target)} vs target` : undefined}
        />
        <KpiCard
          label={year === cy ? `${MO[m]} ${year}` : `FY ${year}`}
          value={money(year === cy ? o.C[m] + o.P[m] : both)}
          sub="confirmed + pipeline"
        />
      </KpiGrid>

      <div className="grid gap-3 sm:grid-cols-3">
        {stageTotals(o).map((s) => (
          <KpiCard
            key={s.stage}
            label={s.stage}
            value={money(s.rem)}
            sub={`${s.count} deal${s.count === 1 ? '' : 's'} · ${money(s.weighted)} weighted`}
            active={stage === s.stage}
            onClick={() => setStage(stage === s.stage ? '' : s.stage)}
          />
        ))}
      </div>

      {accounts.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Pipeline by customer</CardTitle>
            <CardDescription>
              Open months of {year} and all of {year + 1}. Select a customer to filter the list.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-1">
            {accounts.map((a) => (
              <Item key={a.account} asChild size="sm" variant={account === a.account ? 'muted' : 'default'}>
                <button
                  type="button"
                  aria-pressed={account === a.account}
                  className="cursor-pointer text-left hover:bg-muted"
                  onClick={() => setAccount(account === a.account ? '' : a.account)}
                >
                  <ItemContent className="min-w-40 flex-none basis-48">
                    <ItemTitle>{a.account}</ItemTitle>
                    <ItemDescription>
                      {a.count} deal{a.count === 1 ? '' : 's'}
                    </ItemDescription>
                  </ItemContent>
                  <ItemContent className="min-w-32 gap-1.5">
                    <Progress value={(a.rem / accMax) * 100} aria-label={`${a.account} ${year}`} className="h-2" />
                    <Progress
                      value={(a.nx / accMax) * 100}
                      aria-label={`${a.account} ${year + 1}`}
                      className="h-2 *:data-[slot=progress-indicator]:bg-chart-4"
                    />
                  </ItemContent>
                  <ItemActions className="flex-col items-end gap-0 tabular-nums">
                    <span className="font-medium">{money(a.rem)}</span>
                    <span className="text-xs text-muted-foreground">
                      {money(a.nx)} in {year + 1}
                    </span>
                  </ItemActions>
                </button>
              </Item>
            ))}
          </CardContent>
        </Card>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <FilterSelect value={stage} onChange={setStage} allLabel="All stages" label="Stage" options={OPEN_STAGES.map((s) => s.stage)} />
        <FilterSelect value={account} onChange={setAccount} allLabel="All customers" label="Customer" options={uniqueSorted(o.pipe.map(accountOf))} />
        <FilterSelect
          value={srManager}
          onChange={setSrManager}
          allLabel="All Sr. managers"
          label="Sr. manager"
          options={uniqueSorted(o.pipe.map((p) => p.sr_manager_name))}
        />
        <span className="ml-auto text-sm text-muted-foreground tabular-nums">
          {list.length} of {o.pipe.length} opportunities
        </span>
      </div>

      {list.length ? (
        <div className="rounded-xl border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Customer · opportunity</TableHead>
                <TableHead>Stage</TableHead>
                <TableHead>Probability</TableHead>
                <TableHead>Opp ID</TableHead>
                <TableHead>Sr. manager</TableHead>
                <TableHead>Start → end</TableHead>
                <TableHead className="text-right">{year}</TableHead>
                <TableHead className="text-right">{year + 1}</TableHead>
                <TableHead className="text-right">Weighted {year}</TableHead>
                <TableHead>
                  <span className="sr-only">Edit</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.map((p) => {
                const r = rowOf(o, p.id)
                const prob = probOf(p)
                const span = spanOf(p)
                return (
                  <TableRow key={p.id}>
                    <TableCell className="min-w-56">
                      <div className="font-medium">{accountOf(p)}</div>
                      <div className="text-xs text-muted-foreground">{p.name}</div>
                    </TableCell>
                    <TableCell>
                      <Select value={stageOf(p)} onValueChange={(v) => void changeStage(p, v as PipelineStage)}>
                        <SelectTrigger size="sm" className="w-36" aria-label={`Stage of ${p.name}`}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {STAGES.map((s) => (
                            <SelectItem key={s.stage} value={s.stage}>
                              {s.stage}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Progress value={prob} className="w-16" aria-label={`Win probability ${prob}%`} />
                        <span className="tabular-nums">{prob}%</span>
                      </div>
                    </TableCell>
                    <TableCell className="font-mono text-xs">{p.opp_id || <span className="text-muted-foreground">–</span>}</TableCell>
                    <TableCell>{p.sr_manager_name || <span className="text-muted-foreground">–</span>}</TableCell>
                    <TableCell className="text-xs whitespace-nowrap text-muted-foreground">
                      {fmtDate(span.start) || '–'} → {fmtDate(span.end) || '–'}
                    </TableCell>
                    <TableCell className="text-right font-medium tabular-nums">{money(r.rem)}</TableCell>
                    <TableCell className="text-right tabular-nums">{money(r.nx)}</TableCell>
                    <TableCell className="text-right tabular-nums">{money(r.weighted)}</TableCell>
                    <TableCell>
                      <Button variant="ghost" size="sm" onClick={() => openSheet(p.id)}>
                        Edit
                      </Button>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </div>
      ) : (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <FunnelIcon />
            </EmptyMedia>
            <EmptyTitle>{o.pipe.length ? 'No opportunities match the filters' : 'No pipeline yet'}</EmptyTitle>
            <EmptyDescription>
              {o.pipe.length ? 'Change the stage, customer or Sr. manager filter.' : 'Add an opportunity to see it next to confirmed revenue.'}
            </EmptyDescription>
          </EmptyHeader>
          {!o.pipe.length && (
            <EmptyContent>
              <Button onClick={() => openSheet(null)}>
                <PlusIcon />
                Add pipeline opportunity
              </Button>
            </EmptyContent>
          )}
        </Empty>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Confirmed vs pipeline, {year}</CardTitle>
          <CardDescription>Actuals for closed months; confirmed and pipeline projections for open months.</CardDescription>
        </CardHeader>
        <CardContent>
          <PipelineChart C={o.C} P={o.P} closed={closed} target={target} />
        </CardContent>
      </Card>

      <ProjectSheet projectId={sheetId} open={sheetOpen} onOpenChange={setSheetOpen} presetPipeline />
      {dialog}
    </div>
  )
}
