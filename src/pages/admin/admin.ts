import { fiscalCalendar, type BillingPeriod, type FiscalIndex } from '@/domain/calendar'
import { isConfirmed, yearList } from '@/domain/revenue'
import type { AppRole, FiscalMonth, Project, RevenueMonth, RevenueTarget } from '@/domain/types'

/** Counts as running work: confirmed (not pipeline, not washed) and not Closed. */
export const isActiveProject = (p: Pick<Project, 'status' | 'stage'>) => isConfirmed(p) && p.status !== 'Closed'

export interface CustomerUse {
  total: number
  active: number
}
/** customer id -> number of projects / active projects. */
export function projectsByCustomer(projects: Pick<Project, 'customer_id' | 'status' | 'stage'>[]) {
  const out = new Map<string, CustomerUse>()
  for (const p of projects) {
    const c = out.get(p.customer_id) ?? { total: 0, active: 0 }
    c.total++
    if (isActiveProject(p)) c.active++
    out.set(p.customer_id, c)
  }
  return out
}

/** Account group used in reports: the account, or the customer name when it is not set. */
export const accountGroup = (c: { name: string; account: string | null }) => c.account || c.name

export interface PersonUse {
  pm: number
  sr: number
  /** Distinct projects where the person is PM or Sr. manager. */
  any: number
}
/** profile id -> number of projects as PM / Sr. manager. */
export function projectsByPerson(projects: Pick<Project, 'pm_id' | 'sr_manager_id'>[]) {
  const out = new Map<string, PersonUse>()
  const get = (id: string) => {
    let u = out.get(id)
    if (!u) out.set(id, (u = { pm: 0, sr: 0, any: 0 }))
    return u
  }
  for (const p of projects) {
    if (p.pm_id) {
      get(p.pm_id).pm++
      get(p.pm_id).any++
    }
    if (p.sr_manager_id) {
      get(p.sr_manager_id).sr++
      if (p.sr_manager_id !== p.pm_id) get(p.sr_manager_id).any++
    }
  }
  return out
}

/** Names like "Asha / Ravi", "A & B", "A, B" or "A and B" are probably several people in one profile. */
export const looksLikeSeveralPeople = (name: string) => /[/&,]|\sand\s/i.test(name)

export const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)

export const roleLabel = (r: AppRole) => r.charAt(0).toUpperCase() + r.slice(1)

/** Billing period containing a date (searches the date's year and January of the next year). */
export function periodOn(fi: FiscalIndex, date: string): BillingPeriod | null {
  const y = Number(date.slice(0, 4))
  const rows = [...fiscalCalendar(fi, y), fiscalCalendar(fi, y + 1)[0]]
  return rows.find((r) => r.start <= date && date <= r.end) ?? null
}

// ---------- billing calendar editing ----------

export const DATE_FIELDS = ['period_start', 'period_end', 'proforma_date', 'vital_date', 'customer_date'] as const
export type DateField = (typeof DATE_FIELDS)[number]
/** Date inputs of one month; '' = not entered (for the period dates the last-Saturday rule applies). */
export type DateDraft = Record<DateField, string>
export type FiscalDates = Pick<FiscalMonth, 'month' | DateField>

export function draftOf(row: FiscalMonth | undefined): DateDraft {
  return {
    period_start: row?.period_start ?? '',
    period_end: row?.period_end ?? '',
    proforma_date: row?.proforma_date ?? '',
    vital_date: row?.vital_date ?? '',
    customer_date: row?.customer_date ?? '',
  }
}

const datesOf = (month: string, d: DateDraft): FiscalDates => ({
  month,
  period_start: d.period_start || null,
  period_end: d.period_end || null,
  proforma_date: d.proforma_date || null,
  vital_date: d.vital_date || null,
  customer_date: d.customer_date || null,
})

/** Fiscal index with the staged drafts applied, to preview the resulting calendar. */
export function stagedIndex(fi: FiscalIndex, drafts: Record<string, DateDraft>): FiscalIndex {
  const out: FiscalIndex = new Map(fi)
  for (const [month, d] of Object.entries(drafts)) {
    const base = fi.get(month)
    out.set(month, { ...datesOf(month, d), closed_at: base?.closed_at ?? null, closed_by: base?.closed_by ?? null })
  }
  return out
}

/** Rows to save: staged months whose dates differ from the saved row (empty -> null). */
export function changedMonths(fi: FiscalIndex, drafts: Record<string, DateDraft>): FiscalDates[] {
  return Object.entries(drafts)
    .filter(([month, d]) => {
      const saved = draftOf(fi.get(month))
      return DATE_FIELDS.some((f) => saved[f] !== d[f])
    })
    .map(([month, d]) => datesOf(month, d))
    .sort((a, b) => a.month.localeCompare(b.month))
}

/** month -> message for periods that end before they start. */
export function periodErrors(rows: Pick<BillingPeriod, 'month' | 'start' | 'end'>[]): Record<string, string> {
  const out: Record<string, string> = {}
  for (const r of rows) if (r.end < r.start) out[r.month] = 'The period ends before it starts.'
  return out
}

// ---------- targets ----------

/** Years for the targets table: years with a target or revenue, the current year and next year, newest first. */
export function targetYears(rows: RevenueMonth[], targets: RevenueTarget[], currentYear: number): number[] {
  const ys = new Set<number>([...yearList(rows, targets), currentYear, currentYear + 1])
  return [...ys].sort((a, b) => b - a)
}
