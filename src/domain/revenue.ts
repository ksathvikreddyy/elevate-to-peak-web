import type { Project, RevenueMonth, RevenueTarget } from './types'
import { MONTH_INDEXES, monthIso, sum } from './format'

/** projectId -> month -> revenue row. */
export type RevenueIndex = Map<string, Map<string, RevenueMonth>>
export type Kind = 'proj' | 'act' | 'gp'

export function indexRevenue(rows: RevenueMonth[]): RevenueIndex {
  const idx: RevenueIndex = new Map()
  for (const r of rows) {
    let m = idx.get(r.project_id)
    if (!m) idx.set(r.project_id, (m = new Map()))
    m.set(r.month, r)
  }
  return idx
}

/** 12 monthly values for a project and year (null = not entered). 'proj' is the effective projection. */
export function vals(idx: RevenueIndex, projectId: string, year: number, kind: Kind): (number | null)[] {
  const m = idx.get(projectId)
  return MONTH_INDEXES.map((i) => {
    const r = m?.get(monthIso(year, i))
    if (!r) return null
    if (kind === 'proj') return r.projected_override ?? r.projected
    if (kind === 'act') return r.actual
    return r.gp_pct
  })
}

export const isPipe = (p: Pick<Project, 'status'>) => p.status === 'Pipeline'
export const isWash = (p: Pick<Project, 'stage'>) => p.stage === 'Wash'
/** Counts as confirmed revenue: not pipeline and not washed (APP-CONTEXT §4.3). */
export const isConfirmed = (p: Pick<Project, 'status' | 'stage'>) => !isPipe(p) && !isWash(p)
export const accountOf = (p: Pick<Project, 'account' | 'customer_name'>) => p.account ?? p.customer_name

export const targetOf = (targets: RevenueTarget[], year: number) => targets.find((t) => t.year === year)?.amount ?? 0

/** Years that have revenue or a target, plus the current year. */
export function yearList(rows: RevenueMonth[], targets: RevenueTarget[]): number[] {
  const ys = new Set<number>([new Date().getFullYear()])
  rows.forEach((r) => ys.add(Number(r.month.slice(0, 4))))
  targets.forEach((t) => ys.add(t.year))
  return [...ys].sort((a, b) => a - b)
}

/** Totals for a list of projects: projected, actual, and forecast (actual for closed months, projection otherwise). */
export function projTotals(idx: RevenueIndex, list: Pick<Project, 'id'>[], year: number, closed: boolean[]) {
  const P = Array<number>(12).fill(0)
  const A = Array<number>(12).fill(0)
  let projForActual = 0
  let actualBoth = 0
  for (const p of list) {
    const pr = vals(idx, p.id, year, 'proj')
    const ac = vals(idx, p.id, year, 'act')
    for (let i = 0; i < 12; i++) {
      P[i] += pr[i] || 0
      if (ac[i] != null) {
        A[i] += ac[i]!
        if (pr[i] != null) {
          projForActual += pr[i]!
          actualBoth += ac[i]!
        }
      }
    }
  }
  const actual = sum(A.map((v, i) => (closed[i] ? v : 0)))
  return {
    P,
    A,
    total: sum(P),
    actual,
    forecast: sum(P.map((v, i) => (closed[i] ? A[i] : v))),
    months: closed.filter(Boolean).length,
    projForActualMonths: projForActual,
    actualBoth,
  }
}

export interface Filters {
  account?: string
  project?: string
  pm?: string
  srManager?: string
  type?: string
}
export const hasFilter = (f: Filters) => !!(f.account || f.project || f.pm || f.srManager || f.type)

/**
 * Everything the dashboard and report need for a year (APP-CONTEXT §4.3): actuals for closed months,
 * projections for open months, forecast, last year, gap to target and needed run-rate.
 */
export function compute(projects: Project[], idx: RevenueIndex, closed: boolean[], target: number, year: number, f: Filters = {}) {
  const list = projects
    .filter(isConfirmed)
    .filter(
      (p) =>
        (!f.account || accountOf(p) === f.account) &&
        (!f.project || p.id === f.project) &&
        (!f.pm || p.pm_name === f.pm) &&
        (!f.srManager || p.sr_manager_name === f.srManager) &&
        (!f.type || p.type === f.type),
    )
  const t = hasFilter(f) ? 0 : target
  const lastClosed = closed.lastIndexOf(true)
  const A = Array<number>(12).fill(0)
  const P = Array<number>(12).fill(0)
  const F = Array<number>(12).fill(0)
  const PY = Array<number>(12).fill(0)
  const bothA = Array<number>(12).fill(0)
  const bothP = Array<number>(12).fill(0)
  const per = list.map((p) => {
    const pr = vals(idx, p.id, year, 'proj')
    const ac = vals(idx, p.id, year, 'act')
    const pa = vals(idx, p.id, year - 1, 'act')
    const pp = vals(idx, p.id, year - 1, 'proj')
    let act = 0
    let rem = 0
    let py = 0
    let pyYtd = 0
    let cur = 0
    let prev = 0
    for (let i = 0; i < 12; i++) {
      P[i] += pr[i] || 0
      const pyv = pa[i] != null ? pa[i]! : pp[i] || 0
      PY[i] += pyv
      py += pyv
      if (closed[i]) {
        A[i] += ac[i] || 0
        act += ac[i] || 0
        F[i] += ac[i] || 0
        pyYtd += pyv
        if (ac[i] != null && pr[i] != null) {
          bothA[i] += ac[i]!
          bothP[i] += pr[i]!
        }
      } else {
        F[i] += pr[i] || 0
        rem += pr[i] || 0
      }
    }
    if (lastClosed >= 0) {
      cur = ac[lastClosed] || 0
      prev = lastClosed > 0 ? ac[lastClosed - 1] || 0 : pa[11] || 0
    }
    return { p, act, rem, fc: act + rem, py, pyYtd, cur, prev }
  })
  const act = sum(A)
  const rem = sum(P.map((v, i) => (closed[i] ? 0 : v)))
  const fc = act + rem
  const open = closed.filter((c) => !c).length
  const nClosed = 12 - open
  return {
    year,
    list,
    per,
    closed,
    t,
    A,
    P,
    F,
    PY,
    act,
    rem,
    fc,
    open,
    nClosed,
    gap: t ? t - fc : null,
    need: t && open ? Math.max(0, t - act) / open : null,
    avgRem: open ? rem / open : 0,
    vA: sum(bothA),
    vP: sum(bothP),
    pyYtd: sum(PY.map((v, i) => (closed[i] ? v : 0))),
    pyFull: sum(PY),
  }
}
export type Computed = ReturnType<typeof compute>

export type Dim = 'account' | 'name' | 'pm' | 'dm'
/** Group computed rows by customer account, project, PM or Sr. manager. */
export function groupDim(D: Computed, dim: Dim) {
  const g: Record<string, { k: string; label: string; sub: string; act: number; rem: number; fc: number; py: number; pyYtd: number; cur: number; prev: number }> = {}
  for (const r of D.per) {
    const p = r.p
    const k = dim === 'name' ? p.id : (dim === 'account' ? accountOf(p) : dim === 'pm' ? p.pm_name : p.sr_manager_name) || 'Not set'
    const o = (g[k] ??= { k, label: dim === 'name' ? p.name : k, sub: dim === 'name' ? accountOf(p) : '', act: 0, rem: 0, fc: 0, py: 0, pyYtd: 0, cur: 0, prev: 0 })
    o.act += r.act
    o.rem += r.rem
    o.fc += r.fc
    o.py += r.py
    o.pyYtd += r.pyYtd
    o.cur += r.cur
    o.prev += r.prev
  }
  return Object.values(g)
}

/** GP% weighted by actual revenue across projects and months (fraction). */
export function gpWeighted(idx: RevenueIndex, list: Pick<Project, 'id'>[], year: number, months: number[]) {
  let rv = 0
  let gp = 0
  for (const p of list) {
    const ac = vals(idx, p.id, year, 'act')
    const g = vals(idx, p.id, year, 'gp')
    for (const i of months) {
      if (ac[i] && g[i] != null) {
        rv += ac[i]!
        gp += ac[i]! * g[i]!
      }
    }
  }
  return rv ? gp / rv : null
}
