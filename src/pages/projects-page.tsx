import { useMemo, useState } from 'react'
import { DownloadIcon, PlusIcon } from 'lucide-react'

import { FilterSelect } from '@/components/app/filter-select'
import { KpiCard, KpiGrid } from '@/components/app/kpi-card'
import { PageHeader } from '@/components/app/page-header'
import { PageError, PageLoading } from '@/components/app/page-state'
import { SearchInput } from '@/components/app/search-input'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useAppData, useRoles } from '@/data/queries'
import { closedMonths, fiscalCalendar } from '@/domain/calendar'
import { CURRENT_YEAR, TODAY, fmtDate, uniqueSorted } from '@/domain/format'
import { hoursPerDay } from '@/domain/projections'
import { isConfirmed, projTotals, targetOf, yearList } from '@/domain/revenue'
import { PROJECT_STATUSES, PROJECT_TYPES, type Project, type ProjectStatus } from '@/domain/types'
import { downloadBook, stamp } from '@/lib/xlsx'
import { ProjectSheet } from '@/pages/project-sheet'
import { filterProjects, projectKpis, statusLabel, type ProjectFilters } from '@/pages/projects/list'
import { BillingStrip, TargetCard } from '@/pages/projects/target-card'

const STATUS_VARIANT: Record<ProjectStatus, 'default' | 'secondary' | 'outline'> = {
  Pipeline: 'outline',
  Confirmed: 'default',
  'On hold': 'secondary',
  Closed: 'secondary',
}

export function ProjectsPage() {
  const { isLoading, error, projects, revenueRows, idx, fi, targets } = useAppData()
  const roles = useRoles()
  const [year, setYear] = useState(CURRENT_YEAR)
  const [filters, setFilters] = useState<ProjectFilters>({ q: '', type: '', status: '', srManager: '', pm: '' })
  const [sheetId, setSheetId] = useState<string | null>(null)
  const [sheetOpen, setSheetOpen] = useState(false)

  const list = useMemo(() => filterProjects(projects, filters), [projects, filters])
  const kpi = useMemo(() => projectKpis(projects), [projects])
  const target = targetOf(targets, year)
  const forecast = useMemo(() => projTotals(idx, projects.filter(isConfirmed), year, closedMonths(fi, year)).forecast, [idx, projects, fi, year])
  const periods = useMemo(() => fiscalCalendar(fi, year), [fi, year])

  if (isLoading) return <PageLoading />
  if (error) return <PageError error={error} />

  const setFilter = (patch: Partial<ProjectFilters>) => setFilters((f) => ({ ...f, ...patch }))
  const openSheet = (id: string | null) => {
    setSheetId(id)
    setSheetOpen(true)
  }
  const today = TODAY()

  const download = () =>
    downloadBook(`elevate-to-peak-projects-${stamp()}.xlsx`, [
      [
        'Projects',
        [
          [
            'Project', 'Customer', 'Account', 'Opportunity ID', 'PS ID', 'Status', 'Stage', 'Win %', 'PM', 'Sr. manager', 'Type',
            'Delivery model', 'Resources', 'Resources (from roles)', 'Roles', 'Value (USD)', 'Start', 'End', 'Expected close', 'WAR',
            'WAR since', 'WAR end', 'Notes', 'Last changed',
          ],
          ...list.map((p) => [
            p.name, p.customer_name, p.account ?? '', p.opp_id ?? '', p.ps_id ?? '', p.status, p.stage ?? '', p.win_prob ?? '',
            p.pm_name ?? '', p.sr_manager_name ?? '', p.type, p.delivery_model ?? '', p.resources ?? '', p.resources_effective ?? '',
            p.role_count ?? 0, p.value ?? '', p.start_date ?? '', p.end_date ?? '', p.close_date ?? '', p.war ? 'Yes' : '',
            p.war_since ?? '', p.war_end ?? '', p.notes ?? '', p.updated_at.slice(0, 10),
          ]),
        ],
      ],
      [
        'Roles',
        [
          ['Project', 'Customer', 'Role', 'People', 'Rate $/hr', 'Hours/day', 'Start', 'End'],
          ...list.flatMap((p) =>
            (roles.data?.get(p.id) ?? []).map((r) => [
              p.name, p.customer_name, r.role, r.headcount, Number(r.rate), hoursPerDay({ hours_per_day: Number(r.hours_per_day) }),
              r.start_date ?? '', r.end_date ?? '',
            ]),
          ),
        ],
      ],
    ])

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Projects"
        description="Every project you add here is available for projections, actuals, pipeline and expenses."
        actions={
          <>
            <Button variant="outline" onClick={download}>
              <DownloadIcon />
              Download
            </Button>
            <Button onClick={() => openSheet(null)}>
              <PlusIcon />
              Add project
            </Button>
          </>
        }
      />

      <TargetCard year={year} years={yearList(revenueRows, targets)} onYear={setYear} target={target} forecast={forecast} />
      <BillingStrip year={year} periods={periods} />

      <KpiGrid className="xl:grid-cols-4">
        <KpiCard label="Active projects" value={kpi.active} sub={`${kpi.closed} closed · ${kpi.pipeline} pipeline`} />
        <KpiCard label="Resources on active projects" value={kpi.resources} sub={`across ${kpi.pms} PM${kpi.pms === 1 ? '' : 's'}`} />
        <KpiCard label="T&M vs fixed fee" value={`${kpi.tm} / ${kpi.fixed}`} sub="active projects" />
        <KpiCard
          label="Missing PS ID"
          value={kpi.missingPsId}
          tone={kpi.missingPsId > 0 ? 'negative' : undefined}
          sub={kpi.missingPsId > 0 ? 'Finance can’t match actuals yet' : 'All active projects have one'}
        />
      </KpiGrid>

      <div className="flex flex-wrap items-center gap-2">
        <SearchInput value={filters.q} onChange={(q) => setFilter({ q })} placeholder="Search name, customer, Opp ID, PS ID, PM" />
        <FilterSelect value={filters.type} onChange={(type) => setFilter({ type })} allLabel="All types" label="Type" options={PROJECT_TYPES} className="w-36" />
        <FilterSelect value={filters.status} onChange={(status) => setFilter({ status })} allLabel="All statuses" label="Status" options={PROJECT_STATUSES} className="w-36" />
        <FilterSelect
          value={filters.srManager}
          onChange={(srManager) => setFilter({ srManager })}
          allLabel="All Sr. managers"
          label="Sr. manager"
          options={uniqueSorted(projects.map((p) => p.sr_manager_name))}
        />
        <FilterSelect value={filters.pm} onChange={(pm) => setFilter({ pm })} allLabel="All PMs" label="PM" options={uniqueSorted(projects.map((p) => p.pm_name))} />
        <span className="ml-auto text-sm text-muted-foreground tabular-nums">
          {list.length} of {projects.length} projects
        </span>
      </div>

      {list.length ? (
        <div className="rounded-xl border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Project</TableHead>
                <TableHead>Opp ID</TableHead>
                <TableHead>PS ID</TableHead>
                <TableHead>Project manager</TableHead>
                <TableHead>Sr. manager</TableHead>
                <TableHead>Type</TableHead>
                <TableHead className="text-right">Resources</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>WAR</TableHead>
                <TableHead>Dates</TableHead>
                <TableHead>
                  <span className="sr-only">Edit</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.map((p) => (
                <ProjectRow key={p.id} p={p} today={today} onOpen={() => openSheet(p.id)} />
              ))}
            </TableBody>
          </Table>
        </div>
      ) : (
        <Empty className="border">
          <EmptyHeader>
            <EmptyTitle>{projects.length ? 'No projects match the filters' : 'No projects yet'}</EmptyTitle>
            <EmptyDescription>{projects.length ? 'Change the search or filters.' : 'Add the first project to start tracking revenue.'}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}

      <ProjectSheet projectId={sheetId} open={sheetOpen} onOpenChange={setSheetOpen} />
    </div>
  )
}

function ProjectRow({ p, today, onOpen }: { p: Project; today: string; onOpen: () => void }) {
  const overdue = !!p.war_end && p.war_end < today
  return (
    <TableRow className="cursor-pointer" onClick={onOpen}>
      <TableCell className="min-w-56">
        <div className="font-medium">{p.name}</div>
        <div className="text-xs text-muted-foreground">
          {p.customer_name}
          {p.account && p.account !== p.customer_name ? ` · ${p.account}` : ''}
        </div>
      </TableCell>
      <TableCell className="font-mono text-xs">{p.opp_id || <span className="text-muted-foreground">–</span>}</TableCell>
      <TableCell className="font-mono text-xs">{p.ps_id || <Badge variant="destructive">Not assigned</Badge>}</TableCell>
      <TableCell>{p.pm_name || <span className="text-muted-foreground">No PM</span>}</TableCell>
      <TableCell>{p.sr_manager_name || <Badge variant="destructive">Missing</Badge>}</TableCell>
      <TableCell>
        <Badge variant={p.type === 'T&M' ? 'secondary' : 'outline'}>{p.type}</Badge>
      </TableCell>
      <TableCell className="text-right tabular-nums">{p.resources_effective ?? ''}</TableCell>
      <TableCell>
        <Badge variant={STATUS_VARIANT[p.status]}>{statusLabel(p)}</Badge>
      </TableCell>
      <TableCell>
        {p.war ? (
          <Badge variant={overdue ? 'destructive' : 'secondary'}>WAR{p.war_end ? ` · ${fmtDate(p.war_end)}` : ''}</Badge>
        ) : (
          <span className="text-muted-foreground">–</span>
        )}
      </TableCell>
      <TableCell className="text-xs whitespace-nowrap text-muted-foreground">
        {p.start_date ? `${fmtDate(p.start_date)} → ${fmtDate(p.end_date) || '–'}` : '–'}
      </TableCell>
      <TableCell>
        <Button
          variant="ghost"
          size="sm"
          onClick={(e) => {
            e.stopPropagation()
            onOpen()
          }}
        >
          Edit
        </Button>
      </TableCell>
    </TableRow>
  )
}
