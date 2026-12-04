import { useMemo, useState } from 'react'
import { CircleDashedIcon, DownloadIcon, PencilIcon, TriangleAlertIcon } from 'lucide-react'

import { KpiCard, KpiGrid } from '@/components/app/kpi-card'
import { PageHeader } from '@/components/app/page-header'
import { PageError, PageLoading } from '@/components/app/page-state'
import { SearchInput } from '@/components/app/search-input'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { Progress } from '@/components/ui/progress'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { useAppData } from '@/data/queries'
import { closedMonths } from '@/domain/calendar'
import { warList, type WarItem } from '@/domain/delivery'
import { CURRENT_YEAR, fmtDate, money } from '@/domain/format'
import { cn } from '@/lib/utils'
import { downloadBook, stamp } from '@/lib/xlsx'
import { ProjectSheet } from '@/pages/project-sheet'
import { filterWar, warSummary, type WarFilter } from '@/pages/war/war-calc'

const FILTERS: [WarFilter, string][] = [
  ['all', 'All'],
  ['overdue', 'Overdue'],
  ['soon', 'Ending ≤ 14 days'],
  ['none', 'No end date'],
]

function UrgencyBadge({ item }: { item: WarItem }) {
  switch (item.urgency) {
    case 'overdue':
      return (
        <Badge variant="destructive">
          <TriangleAlertIcon />
          {item.label}
        </Badge>
      )
    case 'soon':
      return <Badge variant="default">{item.label}</Badge>
    case 'none':
      return (
        <Badge variant="outline" className="border-dashed text-muted-foreground">
          <CircleDashedIcon />
          {item.label}
        </Badge>
      )
    default:
      return <Badge variant="secondary">{item.label}</Badge>
  }
}

/** Projects running without a PO or signed SOW (APP-CONTEXT §4.5). */
export function WorkAtRiskPage() {
  const data = useAppData()
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState<WarFilter>('all')
  // The id is kept while the sheet closes so its content doesn't change during the animation.
  const [sheet, setSheet] = useState<{ id: string | null; open: boolean }>({ id: null, open: false })
  const year = CURRENT_YEAR()

  const all = useMemo(
    () => warList(data.projects, data.idx, closedMonths(data.fi, year), year),
    [data.projects, data.idx, data.fi, year],
  )
  const s = useMemo(() => warSummary(all), [all])
  const rows = useMemo(() => filterWar(all, filter, q), [all, filter, q])

  if (data.isLoading) return <PageLoading />
  if (data.error) return <PageError error={data.error} />

  const barMax = Math.max(1, s.maxDays)
  const toggleFilter = (f: WarFilter) => setFilter((cur) => (cur === f ? 'all' : f))

  const download = () =>
    downloadBook(`elevate-to-peak-work-at-risk-${stamp()}.xlsx`, [
      [
        'Work at risk',
        [
          ['Project', 'Customer', 'PS ID', 'Sr. manager', 'WAR since', 'Days in WAR', 'WAR end', 'Status', 'Project end', `Revenue ${year}`, 'Still to bill'],
          ...rows.map((r) => [
            r.project.name,
            r.project.customer_name,
            r.project.ps_id ?? '',
            r.project.sr_manager_name ?? '',
            r.since ?? '',
            r.days ?? '',
            r.end ?? '',
            r.label,
            r.project.end_date ?? '',
            r.fy,
            r.rem,
          ]),
        ],
      ],
    ])

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Work at risk"
        description="Projects running without a PO or signed SOW, how long they have been at risk and when the WAR is expected to end."
        actions={
          <Button variant="outline" onClick={download} disabled={!rows.length}>
            <DownloadIcon data-icon="inline-start" />
            Download
          </Button>
        }
      />

      <KpiGrid>
        <KpiCard highlight label="Projects in WAR" value={s.count} />
        <KpiCard label={`Revenue exposed ${year}`} value={money(s.fy)} sub={`${money(s.rem)} still to bill`} />
        <KpiCard label="Avg days in WAR" value={s.avgDays ?? '–'} sub={`longest ${s.maxDays} days`} />
        <KpiCard
          label="Overdue"
          value={s.overdue}
          tone="negative"
          active={filter === 'overdue'}
          onClick={() => toggleFilter('overdue')}
        />
        <KpiCard label="No end date" value={s.noEnd} active={filter === 'none'} onClick={() => toggleFilter('none')} />
      </KpiGrid>

      <div className="flex flex-wrap items-center gap-2">
        <SearchInput value={q} onChange={setQ} placeholder="Search project, customer, PS ID, Sr. manager" />
        <ToggleGroup
          type="single"
          variant="outline"
          spacing={0}
          value={filter}
          onValueChange={(v) => v && setFilter(v as WarFilter)}
          aria-label="Filter by urgency"
        >
          {FILTERS.map(([value, label]) => (
            <ToggleGroupItem key={value} value={value}>
              {label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>

      {rows.length ? (
        <div className="rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Project</TableHead>
                <TableHead>PS ID</TableHead>
                <TableHead>Sr. manager</TableHead>
                <TableHead>WAR since</TableHead>
                <TableHead>Days in WAR</TableHead>
                <TableHead>WAR end</TableHead>
                <TableHead>Project end</TableHead>
                <TableHead className="text-right">Revenue {year}</TableHead>
                <TableHead className="text-right">Still to bill</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.project.id}>
                  <TableCell>
                    <div className="font-medium">{r.project.name}</div>
                    <div className="text-xs text-muted-foreground">{r.project.customer_name}</div>
                  </TableCell>
                  <TableCell className="font-mono text-xs">{r.project.ps_id || '–'}</TableCell>
                  <TableCell>{r.project.sr_manager_name || '–'}</TableCell>
                  <TableCell>{fmtDate(r.since) || '–'}</TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <Progress
                        value={((r.days ?? 0) / barMax) * 100}
                        className={cn('w-16', (r.days ?? 0) > 120 && '*:data-[slot=progress-indicator]:bg-destructive')}
                        aria-label={`${r.days ?? 0} days in WAR`}
                      />
                      <span className="font-medium tabular-nums">{r.days ?? '–'}</span>
                    </div>
                  </TableCell>
                  <TableCell>
                    <UrgencyBadge item={r} />
                  </TableCell>
                  <TableCell>{fmtDate(r.project.end_date) || '–'}</TableCell>
                  <TableCell className="text-right tabular-nums">{money(r.fy)}</TableCell>
                  <TableCell className="text-right tabular-nums">{money(r.rem)}</TableCell>
                  <TableCell className="text-right">
                    <Button variant="outline" size="sm" onClick={() => setSheet({ id: r.project.id, open: true })}>
                      <PencilIcon data-icon="inline-start" />
                      Edit
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <TriangleAlertIcon />
            </EmptyMedia>
            <EmptyTitle>{all.length ? 'No projects match the filters' : 'No projects in Work at Risk'}</EmptyTitle>
            <EmptyDescription>
              {all.length
                ? 'Clear the search or choose another filter.'
                : 'Mark a project as Work at Risk in its project form to track it here.'}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}

      <ProjectSheet projectId={sheet.id} open={sheet.open} onOpenChange={(open) => setSheet((cur) => ({ ...cur, open }))} />
    </div>
  )
}
