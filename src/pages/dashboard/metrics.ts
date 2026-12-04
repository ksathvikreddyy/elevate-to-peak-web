import { MO, MONTH_INDEXES, sum, uniqueSorted } from '@/domain/format'
import { accountOf, groupDim, isConfirmed, isPipe, isWash, vals, type Computed, type Dim, type RevenueIndex } from '@/domain/revenue'
import { OPEN_STAGES, defaultProb, type PipelineStage, type Project, type ProjectRole } from '@/domain/types'
import type { SheetRows } from '@/lib/xlsx'

export const DIMS: { key: Dim; label: string }[] = [
  { key: 'account', label: 'Customer' },
  { key: 'name', label: 'Project' },
  { key: 'pm', label: 'PM' },
  { key: 'dm', label: 'Sr. manager' },
]
export const dimLabel = (dim: Dim) => DIMS.find((d) => d.key === dim)!.label

export type GrowthMode = 'yoy' | 'ytd' | 'mom'

/** Filter choices, taken from confirmed projects. The project list is limited to the chosen customer account. */
export function filterOptions(projects: Project[], account?: string) {
  const list = projects.filter(isConfirmed)
  return {
    accounts: uniqueSorted(list.map(accountOf)),
    projects: list
      .filter((p) => !account || accountOf(p) === account)
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((p): [string, string] => [p.id, p.name]),
    pms: uniqueSorted(list.map((p) => p.pm_name)),
    srManagers: uniqueSorted(list.map((p) => p.sr_manager_name)),
  }
}

export const closedIndexes = (closed: boolean[]) => MONTH_INDEXES.filter((i) => closed[i])

/** Actual vs the same closed months last year, in percent (null when last year has nothing to compare). */
export const vsLastYear = (D: Computed) => (D.pyYtd ? (D.act / D.pyYtd - 1) * 100 : null)

/** Index of the closed month with the highest actual, -1 when no month is closed. */
export function bestMonth(D: Computed) {
  let best = -1
  for (const i of closedIndexes(D.closed)) if (best < 0 || D.A[i] > D.A[best]) best = i
  return best
}

export function monthlySeries(D: Computed) {
  return MO.map((month, i) => ({
    month,
    projected: Math.round(D.P[i]),
    actual: D.closed[i] ? Math.round(D.A[i]) : null,
    lastYear: Math.round(D.PY[i]),
    target: D.t ? Math.round(D.t / 12) : null,
  }))
}

/** Cumulative actual (closed months only), forecast and straight-line target. */
export function pathSeries(D: Computed) {
  let a = 0
  let f = 0
  return MO.map((month, i) => {
    if (D.closed[i]) a += D.A[i]
    f += D.F[i]
    return {
      month,
      actual: D.closed[i] ? Math.round(a) : null,
      forecast: Math.round(f),
      target: D.t ? Math.round((D.t / 12) * (i + 1)) : null,
    }
  })
}

/** Open months: what is projected and how much is missing to reach the needed run-rate. */
export function neededSeries(D: Computed) {
  return MONTH_INDEXES.filter((i) => !D.closed[i]).map((i) => ({
    month: MO[i],
    projected: Math.round(D.P[i]),
    shortfall: D.need ? Math.max(0, Math.round(D.need - D.P[i])) : 0,
  }))
}

/** Groups with a positive forecast, largest first, with their share of the total. */
export function ranking(D: Computed, dim: Dim, top = 10) {
  const rows = groupDim(D, dim)
    .filter((o) => o.fc > 0)
    .sort((a, b) => b.fc - a.fc)
  const total = sum(rows.map((o) => o.fc)) || 1
  return rows.slice(0, top).map((o) => ({ ...o, share: o.fc / total }))
}

/** Growth drivers: forecast vs last year, YTD vs same months last year, or last closed month vs the one before. */
export function growth(D: Computed, dim: Dim, mode: GrowthMode, top = 6) {
  const moves = groupDim(D, dim)
    .map((o) => ({ ...o, d: mode === 'yoy' ? o.fc - o.py : mode === 'ytd' ? o.act - o.pyYtd : o.cur - o.prev }))
    .filter((o) => Math.abs(o.d) > 0.5)
  return {
    up: moves.filter((o) => o.d > 0).sort((a, b) => b.d - a.d).slice(0, top),
    down: moves.filter((o) => o.d < 0).sort((a, b) => a.d - b.d).slice(0, top),
    max: Math.max(1, ...moves.map((o) => Math.abs(o.d))),
  }
}

/** Σ effective projection of the open months. */
export const remainingOf = (idx: RevenueIndex, id: string, year: number, closed: boolean[]) =>
  sum(vals(idx, id, year, 'proj').map((v, i) => (closed[i] ? 0 : v)))

/** Actual for closed months, projection for open months. */
export function forecastOf(idx: RevenueIndex, id: string, year: number, closed: boolean[]) {
  const ac = vals(idx, id, year, 'act')
  return sum(vals(idx, id, year, 'proj').map((v, i) => (closed[i] ? ac[i] : v)))
}

/** Headcount from the pricing roles, else the headcount entered on the project. */
export function headcount(p: Pick<Project, 'id' | 'resources' | 'resources_effective'>, roles: Map<string, ProjectRole[]>) {
  const list = roles.get(p.id)
  return list?.length ? sum(list.map((r) => r.headcount)) : (p.resources_effective ?? p.resources)
}

/** Projects won in the year (won_at), largest value (this year + next year) first. */
export function newWins(projects: Project[], idx: RevenueIndex, closed: boolean[], year: number, roles: Map<string, ProjectRole[]>) {
  return projects
    .filter((p) => !isWash(p) && !!p.won_at?.startsWith(String(year)))
    .map((p) => ({
      p,
      fy: forecastOf(idx, p.id, year, closed),
      nx: sum(vals(idx, p.id, year + 1, 'proj')),
      team: headcount(p, roles),
    }))
    .sort((a, b) => b.fy + b.nx - (a.fy + a.nx))
}

/** Open pipeline opportunities with this year's open-month value, next year's value and win probability. */
export function pipelineRows(projects: Project[], idx: RevenueIndex, closed: boolean[], year: number) {
  return projects
    .filter((p) => isPipe(p) && !isWash(p))
    .map((p) => ({
      p,
      stage: (p.stage ?? 'Proposing') as PipelineStage,
      prob: p.win_prob ?? defaultProb(p.stage),
      fy: remainingOf(idx, p.id, year, closed),
      nx: sum(vals(idx, p.id, year + 1, 'proj')),
    }))
    .sort((a, b) => b.fy + b.nx - (a.fy + a.nx))
}
export type PipelineRow = ReturnType<typeof pipelineRows>[number]

/** Pipeline value and probability-weighted value per open stage. */
export function stageSummary(rows: PipelineRow[]) {
  return OPEN_STAGES.map(({ stage }) => {
    const g = rows.filter((r) => r.stage === stage)
    return {
      stage,
      n: g.length,
      value: sum(g.map((r) => r.fy + r.nx)),
      weighted: sum(g.map((r) => ((r.fy + r.nx) * r.prob) / 100)),
    }
  })
}

/** "SAS India Revenue Status" -> "SAS-India-Revenue-Status-FY2026-2026-12-04.pptx". */
export function reportFileName(title: string, year: number, date: string) {
  const base = title.replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-') || 'Report'
  return `${base}-FY${year}-${date}.pptx`
}

/** Dashboard Excel export: Summary, Monthly and one sheet per dimension. */
export function dashboardSheets(D: Computed, gp: number | null): [string, SheetRows][] {
  const yoy = vsLastYear(D)
  return [
    [
      'Summary',
      [
        ['Measure', 'Value'],
        ['Target', D.t],
        ['Actual to date', D.act],
        ['Forecast', D.fc],
        ['Gap', D.gap ?? ''],
        ['Needed per month', D.need ?? ''],
        ['Vs last year %', yoy == null ? '' : Math.round(yoy * 10) / 10],
        ['GP% YTD', gp == null ? '' : Math.round(gp * 1000) / 10],
      ],
    ],
    [
      'Monthly',
      [
        ['Month', 'Projected', 'Actual', 'Forecast', 'Last year'],
        ...MO.map((m, i) => [`${m} ${D.year}`, D.P[i], D.closed[i] ? D.A[i] : '', D.F[i], D.PY[i]]),
      ],
    ],
    ...DIMS.map(({ key, label }): [string, SheetRows] => [
      `By ${label}`,
      [
        [label, 'Actual', 'Still projected', 'Forecast', 'Last year'],
        ...groupDim(D, key)
          .sort((a, b) => b.fc - a.fc)
          .map((o) => [o.label, o.act, o.rem, o.fc, o.py]),
      ],
    ]),
  ]
}
