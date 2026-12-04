import type { RevenueMonth } from './types'
import { fiscalPeriod, workdays, type FiscalIndex } from './calendar'
import { monthIso } from './format'

/** A pricing role as edited in the project form (APP-CONTEXT §4.2). */
export interface RoleInput {
  role: string
  headcount: number
  rate: number
  hours_per_day: number
  start_date: string | null
  end_date: string | null
}

export const hoursPerDay = (r: Pick<RoleInput, 'hours_per_day'>) =>
  !r.hours_per_day || r.hours_per_day > 24 ? 8 : Number(r.hours_per_day)
export const weeklyAmount = (r: RoleInput) => (r.rate > 0 && r.headcount > 0 ? r.headcount * r.rate * hoursPerDay(r) * 5 : 0)

const validRole = (r: RoleInput) =>
  !!r.start_date && !!r.end_date && r.end_date >= r.start_date && r.rate > 0 && r.headcount > 0

/**
 * Projection per fiscal month (first-of-month date -> amount): Mon–Fri days of each role inside the
 * billing period × hours/day × headcount × rate, rounded. Mirrors public.calc_role_projections().
 */
export function rolesMonthly(roles: RoleInput[], fi: FiscalIndex): Record<string, number> {
  const out: Record<string, number> = {}
  for (const r of roles.filter(validRole)) {
    const from = Number(r.start_date!.slice(0, 4))
    const to = Number(r.end_date!.slice(0, 4)) + 1
    for (let y = from; y <= to; y++) {
      for (let i = 0; i < 12; i++) {
        const p = fiscalPeriod(fi, y, i)
        const f = r.start_date! > p.start ? r.start_date! : p.start
        const t = r.end_date! < p.end ? r.end_date! : p.end
        if (t < f) continue
        const k = monthIso(y, i)
        out[k] = (out[k] || 0) + workdays(f, t) * hoursPerDay(r) * r.headcount * r.rate
      }
    }
  }
  for (const k of Object.keys(out)) {
    out[k] = Math.round(out[k])
    if (!out[k]) delete out[k]
  }
  return out
}

/** Earliest start and latest end across roles. */
export function roleSpan(roles: RoleInput[]): { start: string; end: string } | null {
  const v = roles.filter((r) => r.start_date && r.end_date)
  if (!v.length) return null
  return {
    start: v.map((r) => r.start_date!).sort()[0],
    end: v.map((r) => r.end_date!).sort().slice(-1)[0],
  }
}

export interface PlanChange {
  month: string
  oldEffective: number | null
  newEffective: number | null
  projected: number | null
  override: number | null
}

/**
 * Projection months that change when roles or manual overrides change.
 * Months with an actual are never touched; an override wins over the calculated value.
 */
export function planProjections(
  current: Map<string, RevenueMonth> | undefined,
  oldRoles: RoleInput[],
  newRoles: RoleInput[],
  newOverrides: Record<string, number>,
  fi: FiscalIndex,
): PlanChange[] {
  const newCalc = rolesMonthly(newRoles, fi)
  const oldCalc = rolesMonthly(oldRoles, fi)
  const oldOverrides = [...(current?.values() ?? [])].filter((r) => r.projected_override != null).map((r) => r.month)
  const keys = [...new Set([...Object.keys(newCalc), ...Object.keys(oldCalc), ...Object.keys(newOverrides), ...oldOverrides])].sort()
  const changes: PlanChange[] = []
  for (const month of keys) {
    const row = current?.get(month)
    if (row?.actual != null) continue
    const projected = newCalc[month] ?? (month in oldCalc ? null : (row?.projected ?? null))
    const override = newOverrides[month] ?? null
    if ((row?.projected ?? null) === projected && (row?.projected_override ?? null) === override) continue
    changes.push({
      month,
      oldEffective: row ? (row.projected_override ?? row.projected) : null,
      newEffective: override ?? projected,
      projected,
      override,
    })
  }
  return changes
}
