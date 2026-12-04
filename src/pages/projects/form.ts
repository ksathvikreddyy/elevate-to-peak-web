import type { ProjectValues } from '@/data/mutations'
import type { FiscalIndex } from '@/domain/calendar'
import { TODAY, num } from '@/domain/format'
import { hoursPerDay, roleSpan, rolesMonthly, type RoleInput } from '@/domain/projections'
import {
  OPEN_STAGES,
  defaultProb,
  type PipelineStage,
  type Project,
  type ProjectRole,
  type ProjectStatus,
  type ProjectType,
  type RevenueMonth,
} from '@/domain/types'

/** Logic behind the project sheet: form state, validation, values to save and the projection preview. */

export const WIN_PROBS = [10, 25, 40, 50, 75, 90]

/** Form state. Text inputs stay strings until save. */
export interface ProjectDraft {
  name: string
  customer_id: string | null
  opp_id: string
  ps_id: string
  status: ProjectStatus
  stage: PipelineStage | null
  win_prob: number | null
  close_date: string
  war: boolean
  war_since: string
  war_end: string
  pm_id: string | null
  sr_manager_id: string | null
  type: ProjectType
  delivery_model: string | null
  value: string
  start_date: string
  end_date: string
  resources: string
  notes: string
}

export interface RoleDraft {
  key: string
  role: string
  headcount: string
  rate: string
  hours_per_day: string
  start_date: string
  end_date: string
}

let roleKey = 0
export function roleDraft(r: Partial<RoleInput> = {}): RoleDraft {
  return {
    key: `role-${++roleKey}`,
    role: r.role ?? '',
    headcount: String(r.headcount ?? 1),
    rate: r.rate ? String(r.rate) : '',
    hours_per_day: String(r.hours_per_day ? hoursPerDay({ hours_per_day: r.hours_per_day }) : 8),
    start_date: r.start_date ?? '',
    end_date: r.end_date ?? '',
  }
}

export function draftFromProject(p: Project | undefined, presetPipeline = false): ProjectDraft {
  if (!p) {
    return {
      name: '',
      customer_id: null,
      opp_id: '',
      ps_id: '',
      status: presetPipeline ? 'Pipeline' : 'Confirmed',
      stage: presetPipeline ? 'Proposing' : null,
      win_prob: presetPipeline ? 25 : null,
      close_date: '',
      war: false,
      war_since: '',
      war_end: '',
      pm_id: null,
      sr_manager_id: null,
      type: 'T&M',
      delivery_model: null,
      value: '',
      start_date: '',
      end_date: '',
      resources: '',
      notes: '',
    }
  }
  return {
    name: p.name,
    customer_id: p.customer_id,
    opp_id: p.opp_id ?? '',
    ps_id: p.ps_id ?? '',
    status: p.status,
    stage: p.stage,
    win_prob: p.win_prob,
    close_date: p.close_date ?? '',
    war: p.war,
    war_since: p.war_since ?? '',
    war_end: p.war_end ?? '',
    pm_id: p.pm_id,
    sr_manager_id: p.sr_manager_id,
    type: p.type,
    delivery_model: p.delivery_model,
    value: p.value == null ? '' : String(p.value),
    start_date: p.start_date ?? '',
    end_date: p.end_date ?? '',
    resources: p.resources == null ? '' : String(p.resources),
    notes: p.notes ?? '',
  }
}

const isOpenStage = (stage: PipelineStage | null) => OPEN_STAGES.some((s) => s.stage === stage)

/** Status change from the form; entering Pipeline starts at Proposing unless an open stage is already set. */
export function withStatus(d: ProjectDraft, status: ProjectStatus): ProjectDraft {
  if (status !== 'Pipeline' || isOpenStage(d.stage)) return { ...d, status }
  return { ...d, status, stage: 'Proposing', win_prob: defaultProb('Proposing') }
}

/** Stage change from the form sets the default win probability for open stages. */
export function withStage(d: ProjectDraft, stage: PipelineStage): ProjectDraft {
  return { ...d, stage, win_prob: isOpenStage(stage) ? defaultProb(stage) : d.win_prob }
}

export function rolesFromDb(roles: ProjectRole[] | undefined): RoleInput[] {
  return (roles ?? []).map((r) => ({
    role: r.role,
    headcount: Number(r.headcount),
    rate: Number(r.rate),
    hours_per_day: hoursPerDay({ hours_per_day: Number(r.hours_per_day) }),
    start_date: r.start_date,
    end_date: r.end_date,
  }))
}

/** A role row counts once the user typed a role, a rate or a start date. */
export const isRoleStarted = (r: RoleDraft) => !!(r.role.trim() || num(r.rate) || r.start_date)

export function toRoleInputs(rows: RoleDraft[]): RoleInput[] {
  return rows.filter(isRoleStarted).map((r) => ({
    role: r.role.trim(),
    headcount: Math.round(num(r.headcount) ?? 0),
    rate: num(r.rate) ?? 0,
    hours_per_day: hoursPerDay({ hours_per_day: num(r.hours_per_day) ?? 8 }),
    start_date: r.start_date || null,
    end_date: r.end_date || null,
  }))
}

export const sameRoles = (a: RoleInput[], b: RoleInput[]) => JSON.stringify(a) === JSON.stringify(b)

/** Total headcount of the roles, or null when there are none. */
export function roleHeadcount(roles: RoleInput[]): number | null {
  return roles.length ? roles.reduce((t, r) => t + (r.headcount || 0), 0) : null
}

/** Project start / end follow the roles once they have dates. */
export function withRoleDates(d: ProjectDraft, rows: RoleDraft[]): ProjectDraft {
  const span = roleSpan(toRoleInputs(rows))
  return span ? { ...d, start_date: span.start, end_date: span.end } : d
}

export type DraftErrors = Record<string, string>

/** Field errors keyed by field name; role rows use `role:<key>`. Empty object = valid. */
export function validateDraft(
  d: ProjectDraft,
  roles: RoleDraft[],
  others: Pick<Project, 'id' | 'ps_id' | 'opp_id'>[],
  id: string | null,
): DraftErrors {
  const e: DraftErrors = {}
  const rest = others.filter((p) => p.id !== id)
  if (!d.name.trim()) e.name = 'Enter the project name.'
  if (!d.customer_id) e.customer_id = 'Choose or add the customer.'
  const opp = d.opp_id.trim().toUpperCase()
  if (opp && !/^O-\d{7}$/.test(opp)) e.opp_id = 'Use the format O-1234567.'
  else if (opp && rest.some((p) => p.opp_id?.toUpperCase() === opp)) e.opp_id = 'Another project already uses this Opportunity ID.'
  const ps = d.ps_id.trim()
  if (ps && !/^[1-9]\d*$/.test(ps)) e.ps_id = 'Use digits only, without leading zeros.'
  else if (ps && rest.some((p) => p.ps_id === ps)) e.ps_id = 'Another project already uses this PS ID.'
  if (d.status === 'Pipeline' && !d.stage) e.stage = 'Choose the pipeline stage.'
  if (d.war && !d.war_end) e.war_end = 'Enter the WAR end date.'
  else if (d.war && d.war_since && d.war_end < d.war_since) e.war_end = 'WAR end is before WAR since.'
  if (!d.pm_id) e.pm_id = 'Choose or add the project manager.'
  if (!d.sr_manager_id) e.sr_manager_id = 'Choose or add the Sr. manager.'
  if (d.value.trim() && num(d.value) == null) e.value = 'Enter an amount in USD.'
  const res = num(d.resources)
  if (d.resources.trim() && (res == null || res < 0 || !Number.isInteger(res))) e.resources = 'Enter a whole number.'
  if (d.start_date && d.end_date && d.end_date < d.start_date) e.end_date = 'End date is before the start date.'
  for (const r of roles.filter(isRoleStarted)) {
    const rate = num(r.rate) ?? 0
    const hc = num(r.headcount) ?? 0
    const hpd = num(r.hours_per_day)
    if (!r.role.trim() || !(rate > 0) || !(hc > 0) || !r.start_date || !r.end_date) e[`role:${r.key}`] = 'Complete role, headcount, rate and dates.'
    else if (r.end_date < r.start_date) e[`role:${r.key}`] = 'End date is before the start date.'
    else if (hpd != null && (hpd <= 0 || hpd > 24)) e[`role:${r.key}`] = 'Hours per day must be more than 0 and at most 24.'
  }
  return e
}

/**
 * Values to save. Won / Wash also set the status here (the database trigger does the same).
 * Non-pipeline records keep their win probability.
 */
export function projectValues(d: ProjectDraft, old: Pick<Project, 'win_prob'> | undefined): ProjectValues {
  let status = d.status
  let stage = d.stage
  let winProb = old?.win_prob ?? null
  if (d.status === 'Pipeline') {
    stage = stage ?? 'Proposing'
    if (stage === 'Won') status = 'Confirmed'
    if (stage === 'Wash') status = 'Closed'
    winProb = isOpenStage(stage) ? (d.win_prob ?? defaultProb(stage)) : defaultProb(stage)
  } else if (stage === 'Wash' && status !== 'Closed') {
    // A washed record that is reactivated must count again (confirmed = not pipeline and not Wash).
    stage = null
  }
  const res = num(d.resources)
  return {
    name: d.name.trim(),
    customer_id: d.customer_id!,
    opp_id: d.opp_id.trim().toUpperCase() || null,
    ps_id: d.ps_id.trim() || null,
    status,
    stage,
    win_prob: winProb,
    close_date: d.close_date || null,
    war: d.war,
    war_since: d.war ? d.war_since || TODAY() : d.war_since || null,
    war_end: d.war_end || null,
    pm_id: d.pm_id,
    sr_manager_id: d.sr_manager_id,
    type: d.type,
    delivery_model: d.type === 'Fixed fee' ? d.delivery_model : null,
    value: num(d.value),
    start_date: d.start_date || null,
    end_date: d.end_date || null,
    resources: res == null ? null : Math.round(res),
    notes: d.notes.trim() || null,
  }
}

/** Overrides currently saved for the project's open months (month -> amount). */
export function initialOverrides(current: Map<string, RevenueMonth> | undefined): Record<string, number> {
  const out: Record<string, number> = {}
  for (const r of current?.values() ?? []) if (r.projected_override != null && r.actual == null) out[r.month] = Number(r.projected_override)
  return out
}

export interface PreviewMonth {
  month: string
  /** Projection from the roles (or the kept saved projection when no role covers the month). */
  calc: number | null
  override: number | null
  actual: number | null
  /** What the month will show: the actual when locked, else override ?? calc. */
  value: number | null
}

/**
 * Month-by-month preview of the projections the sheet would save (same rules as planProjections).
 * Months with an actual are shown (locked) only where the roles cover them.
 */
export function previewMonths(
  current: Map<string, RevenueMonth> | undefined,
  oldRoles: RoleInput[],
  newRoles: RoleInput[],
  overrides: Record<string, number>,
  fi: FiscalIndex,
): PreviewMonth[] {
  const calc = rolesMonthly(newRoles, fi)
  const oldCalc = rolesMonthly(oldRoles, fi)
  const keys = [...new Set([...Object.keys(calc), ...Object.keys(overrides), ...(current?.keys() ?? [])])].sort()
  const out: PreviewMonth[] = []
  for (const month of keys) {
    const row = current?.get(month)
    const actual = row?.actual ?? null
    if (actual != null && calc[month] == null) continue
    const base = calc[month] ?? (month in oldCalc ? null : (row?.projected ?? null))
    const override = actual == null ? (overrides[month] ?? null) : null
    const value = actual ?? override ?? base
    if (value == null) continue
    out.push({ month, calc: base, override, actual, value })
  }
  return out
}
