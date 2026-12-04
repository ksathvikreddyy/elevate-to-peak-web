import type { ActualInput, ProjectionInput } from '@/data/mutations'
import { MONTH_INDEXES, includesText, monthIso, sum } from '@/domain/format'
import { accountOf, isConfirmed, vals, type RevenueIndex } from '@/domain/revenue'
import type { Project } from '@/domain/types'

/** Pure helpers for the Projections and Actuals grids (staged edits, filters, statuses). */

export const cellKey = (projectId: string, i: number) => `${projectId}|${i}`
export function parseCellKey(key: string) {
  const at = key.lastIndexOf('|')
  return { projectId: key.slice(0, at), i: Number(key.slice(at + 1)) }
}

const rowOf = (idx: RevenueIndex, projectId: string, year: number, i: number) => idx.get(projectId)?.get(monthIso(year, i))

/** Confirmed projects sorted by customer, then name. */
export const confirmedProjects = (projects: Project[]) =>
  projects.filter(isConfirmed).sort((a, b) => a.customer_name.localeCompare(b.customer_name) || a.name.localeCompare(b.name))

export interface GridFilter {
  q: string
  account: string
  pm: string
  srManager?: string
}
export const isFiltered = (f: GridFilter) => !!(f.q || f.account || f.pm || f.srManager)
export const matchesFilter = (p: Project, f: GridFilter) =>
  includesText(f.q, p.name, p.customer_name, p.ps_id) &&
  (!f.account || accountOf(p) === f.account) &&
  (!f.pm || p.pm_name === f.pm) &&
  (!f.srManager || p.sr_manager_name === f.srManager)

/** The project has a projection or an actual in the year. */
export const hasYearRevenue = (idx: RevenueIndex, projectId: string, year: number) =>
  vals(idx, projectId, year, 'act').some((v) => v != null) || !!sum(vals(idx, projectId, year, 'proj'))

// ---------- projections ----------

/** Staged projection edits: cell key -> new manual override (null = back to the calculated value). */
export type ProjectionEdits = Record<string, number | null>

/** Stage an edited cell; drops the edit when it changes neither the effective projection nor the override. */
export function stageProjection(edits: ProjectionEdits, idx: RevenueIndex, year: number, projectId: string, i: number, value: number | null) {
  const r = rowOf(idx, projectId, year, i)
  const override = r?.projected_override ?? null
  const projected = r?.projected ?? null
  const unchanged = value === override || (override == null && value === projected)
  const key = cellKey(projectId, i)
  const next = { ...edits }
  if (unchanged) delete next[key]
  else next[key] = value
  return next
}

/** Effective projection of a cell including a staged edit. */
export function effectiveProjection(edits: ProjectionEdits, idx: RevenueIndex, year: number, projectId: string, i: number) {
  const r = rowOf(idx, projectId, year, i)
  const key = cellKey(projectId, i)
  if (key in edits) return edits[key] ?? r?.projected ?? null
  return r ? (r.projected_override ?? r.projected) : null
}

export interface ProjectionChange {
  projectId: string
  i: number
  current: number | null
  next: number | null
  calculated: number | null
  /** The override is removed, so the month returns to the calculated value. */
  cleared: boolean
}
export function projectionChanges(edits: ProjectionEdits, idx: RevenueIndex, year: number): ProjectionChange[] {
  return Object.entries(edits).map(([key, value]) => {
    const { projectId, i } = parseCellKey(key)
    const r = rowOf(idx, projectId, year, i)
    const calculated = r?.projected ?? null
    return {
      projectId,
      i,
      current: r ? (r.projected_override ?? r.projected) : null,
      next: value ?? calculated,
      calculated,
      cleared: value == null,
    }
  })
}

/** Save payload per project: the calculated value is kept and the edit becomes the manual override. */
export function projectionSaves(changes: ProjectionChange[], year: number) {
  const by = new Map<string, ProjectionInput[]>()
  for (const c of changes) {
    const list = by.get(c.projectId) ?? []
    list.push({ month: monthIso(year, c.i), projected: c.calculated, projected_override: c.cleared ? null : c.next })
    by.set(c.projectId, list)
  }
  return by
}

/** Month totals for the grid footer: actuals for closed months, effective projections (with edits) otherwise. */
export function projectionColumnTotals(list: Pick<Project, 'id'>[], idx: RevenueIndex, year: number, closed: boolean[], edits: ProjectionEdits) {
  return MONTH_INDEXES.map((i) =>
    sum(list.map((p) => (closed[i] ? rowOf(idx, p.id, year, i)?.actual : effectiveProjection(edits, idx, year, p.id, i)))),
  )
}

// ---------- actuals ----------

export type ActualStatusKey = 'ontrack' | 'above' | 'below' | 'noproj' | 'missing' | 'none'
export const ACTUAL_STATUS_LABELS: Record<ActualStatusKey, string> = {
  ontrack: 'On track',
  above: 'Above projection',
  below: 'Below projection',
  noproj: 'Not projected',
  missing: 'No actual yet',
  none: '–',
}

/** Actual vs projection over the closed months; on track within ±5 %. */
export function actualStatus(idx: RevenueIndex, projectId: string, year: number, closed: boolean[]) {
  const pr = vals(idx, projectId, year, 'proj')
  const ac = vals(idx, projectId, year, 'act')
  let A = 0
  let P = 0
  let has = false
  for (let i = 0; i < 12; i++) {
    if (!closed[i]) continue
    if (ac[i] != null) {
      A += ac[i]!
      has = true
    }
    P += pr[i] || 0
  }
  const k: ActualStatusKey =
    !has && !P ? 'none' : !P ? 'noproj' : !has ? 'missing' : Math.abs((A - P) / P) <= 0.05 ? 'ontrack' : A > P ? 'above' : 'below'
  return { k, A, P, pct: P ? (A - P) / P : null }
}

/** Why closing a month may be premature: no actuals at all, or less than 70 % of the projection. */
export function closeWarning(hasActual: boolean, actual: number, projected: number): 'no-actuals' | 'low' | null {
  if (!hasActual) return 'no-actuals'
  if (projected > 0 && actual < projected * 0.7) return 'low'
  return null
}

/** Columns of the actuals grid: closed months, plus the first open month after the last closed one while editing. */
export function actualMonths(closed: boolean[], editing: boolean) {
  const next = closed.lastIndexOf(true) + 1
  return MONTH_INDEXES.filter((i) => closed[i] || (editing && i === next))
}

/** Staged actual edits: cell key -> new actual and / or GP% (fraction). */
export type ActualEdit = { actual?: number | null; gp?: number | null }
export type ActualEdits = Record<string, ActualEdit>

const same = (a: number | null, b: number | null) => (a == null || b == null ? a === b : Math.abs(a - b) < 1e-9)

export function stageActual(
  edits: ActualEdits,
  idx: RevenueIndex,
  year: number,
  projectId: string,
  i: number,
  field: 'actual' | 'gp',
  value: number | null,
) {
  const r = rowOf(idx, projectId, year, i)
  const current = field === 'actual' ? (r?.actual ?? null) : (r?.gp_pct ?? null)
  const key = cellKey(projectId, i)
  const edit: ActualEdit = { ...edits[key] }
  if (same(value, current)) delete edit[field]
  else edit[field] = value
  const next = { ...edits }
  if (Object.keys(edit).length) next[key] = edit
  else delete next[key]
  return next
}

/** Actual and GP% of a cell including staged edits. */
export function actualValue(edits: ActualEdits, idx: RevenueIndex, year: number, projectId: string, i: number) {
  const r = rowOf(idx, projectId, year, i)
  const e = edits[cellKey(projectId, i)]
  return {
    actual: e && 'actual' in e ? (e.actual ?? null) : (r?.actual ?? null),
    gp: e && 'gp' in e ? (e.gp ?? null) : (r?.gp_pct ?? null),
  }
}

export interface ActualChange extends ActualInput {
  i: number
  currentActual: number | null
  currentGp: number | null
}
/** Rows for saveActuals: both values per row, the current one where only the other was edited. */
export function actualChanges(edits: ActualEdits, idx: RevenueIndex, year: number): ActualChange[] {
  return Object.keys(edits).map((key) => {
    const { projectId, i } = parseCellKey(key)
    const r = rowOf(idx, projectId, year, i)
    const v = actualValue(edits, idx, year, projectId, i)
    return {
      project_id: projectId,
      month: monthIso(year, i),
      actual: v.actual,
      gp_pct: v.gp,
      i,
      currentActual: r?.actual ?? null,
      currentGp: r?.gp_pct ?? null,
    }
  })
}

/** GP% colour band: ≥ 40 % fine, ≥ 30 % watch, below that low. */
export const gpBand = (g: number | null | undefined): 'ok' | 'watch' | 'low' | 'none' =>
  g == null ? 'none' : g >= 0.4 ? 'ok' : g >= 0.3 ? 'watch' : 'low'
