import { useMemo, useState } from 'react'
import { DownloadIcon, PresentationIcon, XIcon } from 'lucide-react'

import { FilterSelect } from '@/components/app/filter-select'
import { KpiCard, KpiGrid } from '@/components/app/kpi-card'
import { PageHeader } from '@/components/app/page-header'
import { PageError, PageLoading } from '@/components/app/page-state'
import { YearSelect } from '@/components/app/year-select'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useAppData, useRoles } from '@/data/queries'
import { closedMonths } from '@/domain/calendar'
import { warList } from '@/domain/delivery'
import { CURRENT_YEAR, MO, money, pct1 } from '@/domain/format'
import { compute, gpWeighted, hasFilter, targetOf, yearList, type Dim, type Filters } from '@/domain/revenue'
import { PROJECT_TYPES } from '@/domain/types'
import { downloadBook, stamp } from '@/lib/xlsx'
import { MonthlyChart, NeededChart, PathChart, TargetChart } from '@/pages/dashboard/dashboard-charts'
import { GrowthCard, RankingCard } from '@/pages/dashboard/dimension-cards'
import { DIMS, closedIndexes, dashboardSheets, filterOptions, vsLastYear, type GrowthMode } from '@/pages/dashboard/metrics'
import { ReportDialog } from '@/pages/dashboard/report-dialog'
import { WarCard } from '@/pages/dashboard/war-card'

const pctOf = (a: number, b: number) => `${Math.round((a / b) * 100)}%`

export function DashboardPage() {
  const data = useAppData()
  const roles = useRoles()
  const [year, setYear] = useState(CURRENT_YEAR)
  const [f, setF] = useState<Filters>({})
  const [dim, setDim] = useState<Dim>('account')
  const [mode, setMode] = useState<GrowthMode>('yoy')
  const [reportOpen, setReportOpen] = useState(false)
  const { projects, idx, fi, targets, revenueRows } = data

  const D = useMemo(
    () => compute(projects, idx, closedMonths(fi, year), targetOf(targets, year), year, f),
    [projects, idx, fi, targets, year, f],
  )
  const gp = useMemo(() => gpWeighted(idx, D.list, year, closedIndexes(D.closed)), [idx, D, year])
  const options = useMemo(() => filterOptions(projects, f.account), [projects, f.account])
  const years = useMemo(() => yearList(revenueRows, targets), [revenueRows, targets])
  const warYear = CURRENT_YEAR()
  const war = useMemo(() => warList(projects, idx, closedMonths(fi, warYear), warYear), [projects, idx, fi, warYear])

  if (data.isLoading) return <PageLoading />
  if (data.error) return <PageError error={data.error} />

  const filtered = hasFilter(f)
  const yoy = vsLastYear(D)
  const lastClosed = D.closed.lastIndexOf(true)
  const set = (patch: Filters) => setF((cur) => ({ ...cur, ...patch }))
  const download = () => downloadBook(`elevate-to-peak-dashboard-${year}-${stamp()}.xlsx`, dashboardSheets(D, gp))

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Dashboard"
        description={`FY ${year} · ${lastClosed >= 0 ? `actuals through ${MO[lastClosed]} ${year}` : 'no months closed yet'}`}
        actions={
          <>
            <YearSelect value={year} years={years} onChange={setYear} />
            <Button onClick={() => setReportOpen(true)} disabled={roles.isLoading}>
              <PresentationIcon data-icon="inline-start" />
              Generate report
            </Button>
            <Button variant="outline" onClick={download}>
              <DownloadIcon data-icon="inline-start" />
              Download
            </Button>
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <FilterSelect
          label="Customer"
          allLabel="All customers"
          value={f.account ?? ''}
          onChange={(v) => set({ account: v, project: '' })}
          options={options.accounts}
        />
        <FilterSelect
          label="Project"
          allLabel="All projects"
          className="w-56"
          value={f.project ?? ''}
          onChange={(v) => set({ project: v })}
          options={options.projects}
        />
        <FilterSelect label="PM" allLabel="All PMs" value={f.pm ?? ''} onChange={(v) => set({ pm: v })} options={options.pms} />
        <FilterSelect
          label="Sr. manager"
          allLabel="All Sr. managers"
          value={f.srManager ?? ''}
          onChange={(v) => set({ srManager: v })}
          options={options.srManagers}
        />
        <FilterSelect
          label="Type"
          allLabel="All types"
          className="w-36"
          value={f.type ?? ''}
          onChange={(v) => set({ type: v })}
          options={PROJECT_TYPES}
        />
        {filtered && (
          <Button variant="ghost" onClick={() => setF({})}>
            <XIcon data-icon="inline-start" />
            Reset
          </Button>
        )}
      </div>

      <KpiGrid className="lg:grid-cols-4 xl:grid-cols-4 2xl:grid-cols-7">
        <KpiCard
          label="Target"
          value={D.t ? money(D.t) : 'Filtered'}
          sub={D.t ? `${money(D.t / 12)} / month` : filtered ? 'target is practice-wide' : 'not set'}
          highlight
        />
        <KpiCard label="Actual" value={money(D.act)} sub={D.t ? `${pctOf(D.act, D.t)} of target` : `${D.nClosed} months closed`} />
        <KpiCard label="Forecast" value={money(D.fc)} sub={D.t ? `${pctOf(D.fc, D.t)} of target` : 'actual + projected'} />
        <KpiCard
          label="Gap"
          value={D.gap == null ? '–' : D.gap > 0 ? money(D.gap) : `+${money(-D.gap)}`}
          sub={D.gap == null ? '' : D.gap > 0 ? 'short of target' : 'ahead'}
          tone={D.gap != null && D.gap > 0 ? 'negative' : undefined}
        />
        <KpiCard
          label="Needed / month"
          value={D.need != null ? money(D.need) : '–'}
          sub={D.need != null ? `vs ${money(D.avgRem)} projected` : ''}
          tone={D.need != null && D.need > D.avgRem ? 'negative' : undefined}
        />
        <KpiCard
          label="Vs last year"
          value={yoy == null ? '–' : `${yoy >= 0 ? '+' : ''}${yoy.toFixed(1)}%`}
          sub={`same months ${year - 1}`}
          tone={yoy != null && yoy < 0 ? 'negative' : undefined}
        />
        <KpiCard label="GP% YTD" value={pct1(gp)} sub="weighted by revenue" />
      </KpiGrid>

      <div className="grid gap-4 lg:grid-cols-3">
        <MonthlyChart D={D} />
        <TargetChart D={D} filtered={filtered} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <PathChart D={D} />
        <NeededChart D={D} filtered={filtered} />
      </div>

      <Tabs value={dim} onValueChange={(v) => setDim(v as Dim)}>
        <TabsList>
          {DIMS.map((d) => (
            <TabsTrigger key={d.key} value={d.key}>
              {d.label}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value={dim} className="grid gap-4 lg:grid-cols-2">
          <RankingCard D={D} dim={dim} />
          <GrowthCard D={D} dim={dim} mode={mode} onModeChange={setMode} />
        </TabsContent>
      </Tabs>

      <h2 className="text-lg font-semibold tracking-tight">Delivery</h2>
      <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
        <WarCard items={war} year={warYear} />
      </div>

      <ReportDialog
        open={reportOpen}
        onOpenChange={setReportOpen}
        data={{ projects, idx, fi, targets, roles: roles.data ?? new Map(), year }}
      />
    </div>
  )
}
