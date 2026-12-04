import type { FiscalMonth } from './types'
import { addDays, iso, monthIso, pd } from './format'

/** Billing calendar (APP-CONTEXT §4.1); mirrors public.fiscal_period() in the database. */
export type FiscalIndex = Map<string, FiscalMonth>
export const indexFiscal = (rows: FiscalMonth[]): FiscalIndex => new Map(rows.map((r) => [r.month, r]))

/** Last Saturday of month i (0-based) of year y. */
export function lastSaturday(y: number, i: number): string {
  const d = new Date(Date.UTC(y, i + 1, 0))
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 1) % 7))
  return iso(d)
}

/** Mon–Fri days between two dates, inclusive. */
export function workdays(from: string, to: string): number {
  let n = 0
  const end = pd(to).getTime()
  for (let t = pd(from).getTime(); t <= end; t += 864e5) {
    const w = new Date(t).getUTCDay()
    if (w !== 0 && w !== 6) n++
  }
  return n
}

export interface PeriodDates {
  start: string
  end: string
  source: 'finance' | 'rule'
}

/** Finance dates when entered, else from the day after the previous period's end to the last Saturday. */
export function fiscalPeriod(fi: FiscalIndex, y: number, i: number): PeriodDates {
  const row = fi.get(monthIso(y, i))
  const py = i === 0 ? y - 1 : y
  const pi = i === 0 ? 11 : i - 1
  const prevEnd = fi.get(monthIso(py, pi))?.period_end ?? lastSaturday(py, pi)
  return {
    start: row?.period_start ?? addDays(prevEnd, 1),
    end: row?.period_end ?? lastSaturday(y, i),
    source: row?.period_end ? 'finance' : 'rule',
  }
}

export interface BillingPeriod extends PeriodDates {
  month: string
  index: number
  workdays: number
  closed: boolean
  closedAt: string | null
  proformaDate: string | null
  vitalDate: string | null
  customerDate: string | null
}

export function fiscalCalendar(fi: FiscalIndex, year: number): BillingPeriod[] {
  return Array.from({ length: 12 }, (_, i) => {
    const month = monthIso(year, i)
    const row = fi.get(month)
    const p = fiscalPeriod(fi, year, i)
    return {
      ...p,
      month,
      index: i,
      workdays: workdays(p.start, p.end),
      closed: !!row?.closed_at,
      closedAt: row?.closed_at ?? null,
      proformaDate: row?.proforma_date ?? null,
      vitalDate: row?.vital_date ?? null,
      customerDate: row?.customer_date ?? null,
    }
  })
}

/** A month is closed when Finance has set fiscal_months.closed_at. */
export const closedMonths = (fi: FiscalIndex, year: number): boolean[] =>
  Array.from({ length: 12 }, (_, i) => !!fi.get(monthIso(year, i))?.closed_at)
