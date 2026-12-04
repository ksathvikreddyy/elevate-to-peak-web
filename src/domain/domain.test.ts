import { describe, expect, it } from 'vitest'

import { closedMonths, fiscalCalendar, fiscalPeriod, indexFiscal, lastSaturday, workdays } from './calendar'
import { planProjections, rolesMonthly, type RoleInput } from './projections'
import { compute, indexRevenue, projTotals, vals } from './revenue'
import { warList } from './delivery'
import { money, num, pct1 } from './format'
import type { FiscalMonth, Project, RevenueMonth } from './types'

const fiscal = (month: string, patch: Partial<FiscalMonth> = {}): FiscalMonth => ({
  month, period_start: null, period_end: null, proforma_date: null, vital_date: null, customer_date: null, closed_at: null, closed_by: null, ...patch,
})
const rev = (project_id: string, month: string, patch: Partial<RevenueMonth> = {}): RevenueMonth => ({
  project_id, month, projected: null, projected_override: null, actual: null, gp_pct: null,
  created_at: '', created_by: null, updated_at: '', updated_by: null, ...patch,
})
const project = (id: string, patch: Partial<Project> = {}): Project => ({
  id, name: id, status: 'Confirmed', stage: null, type: 'T&M', customer_id: 'c', customer_name: 'Acme', account: null,
  pm_id: null, pm_name: 'Pat', sr_manager_id: null, sr_manager_name: 'Sam', ps_id: null, opp_id: null, win_prob: null,
  delivery_model: null, start_date: null, end_date: null, resources: null, resources_effective: null, role_count: null,
  value: null, close_date: null, delivery_locs: [], war: false, war_since: null, war_end: null, war_days: null,
  war_days_left: null, war_urgency: null, won_at: null, washed_at: null, notes: null, is_confirmed: true,
  created_at: '', created_by: null, updated_at: '', updated_by: null, ...patch,
})

describe('billing calendar', () => {
  it('ends each period on the last Saturday of the month', () => {
    expect(lastSaturday(2026, 9)).toBe('2026-10-31')
    expect(lastSaturday(2026, 0)).toBe('2026-01-31')
    expect(lastSaturday(2026, 1)).toBe('2026-02-28')
  })
  it('starts the day after the previous period and prefers Finance dates', () => {
    const fi = indexFiscal([fiscal('2026-01-01', { period_start: '2025-12-28', period_end: '2026-01-31' })])
    expect(fiscalPeriod(fi, 2026, 0)).toEqual({ start: '2025-12-28', end: '2026-01-31', source: 'finance' })
    expect(fiscalPeriod(fi, 2026, 1)).toEqual({ start: '2026-02-01', end: '2026-02-28', source: 'rule' })
    expect(fiscalPeriod(indexFiscal([]), 2026, 9)).toEqual({ start: '2026-09-27', end: '2026-10-31', source: 'rule' })
  })
  it('counts Monday–Friday days and closed months', () => {
    expect(workdays('2026-09-27', '2026-10-31')).toBe(25)
    const fi = indexFiscal([fiscal('2026-02-01', { closed_at: '2026-03-05T00:00:00Z' })])
    expect(closedMonths(fi, 2026).slice(0, 3)).toEqual([false, true, false])
    expect(fiscalCalendar(fi, 2026)[1].closed).toBe(true)
  })
})

describe('projections from roles', () => {
  const role: RoleInput = { role: 'Software Engineer', headcount: 3, rate: 32, hours_per_day: 8, start_date: '2026-09-01', end_date: '2027-03-31' }
  it('multiplies workdays in each billing period by hours, headcount and rate', () => {
    const m = rolesMonthly([role], indexFiscal([]))
    expect(m['2026-10-01']).toBe(25 * 8 * 3 * 32)
    expect(Object.keys(m)[0]).toBe('2026-09-01')
    // 28–31 Mar 2027 falls after the last Saturday of March, so it bills in April.
    expect(Object.keys(m).at(-1)).toBe('2027-04-01')
  })
  it('never changes months with actuals and keeps overrides', () => {
    const current = new Map([
      ['2026-10-01', rev('p', '2026-10-01', { projected: 1, actual: 500 })],
      ['2026-11-01', rev('p', '2026-11-01', { projected: 1 })],
    ])
    const plan = planProjections(current, [], [role], { '2026-12-01': 999 }, indexFiscal([]))
    expect(plan.find((c) => c.month === '2026-10-01')).toBeUndefined()
    expect(plan.find((c) => c.month === '2026-11-01')?.oldEffective).toBe(1)
    expect(plan.find((c) => c.month === '2026-12-01')).toMatchObject({ override: 999, newEffective: 999 })
  })
})

describe('forecast', () => {
  const projects = [project('a'), project('b', { status: 'Pipeline', stage: 'Proposing' }), project('c', { stage: 'Wash', status: 'Closed' })]
  const idx = indexRevenue([
    rev('a', '2026-01-01', { projected: 100, actual: 90 }),
    rev('a', '2026-02-01', { projected: 100, projected_override: 120 }),
    rev('b', '2026-02-01', { projected: 1000 }),
    rev('c', '2026-02-01', { projected: 1000 }),
    rev('a', '2025-01-01', { actual: 80 }),
  ])
  const closed = [true, ...Array(11).fill(false)]
  it('uses actuals for closed months and the effective projection for open months', () => {
    expect(vals(idx, 'a', 2026, 'proj').slice(0, 2)).toEqual([100, 120])
    const D = compute(projects, idx, closed, 1200, 2026)
    expect(D.list.map((p) => p.id)).toEqual(['a'])
    expect(D.act).toBe(90)
    expect(D.fc).toBe(210)
    expect(D.gap).toBe(990)
    expect(D.need).toBeCloseTo((1200 - 90) / 11)
    expect(D.pyYtd).toBe(80)
  })
  it('ignores the target when a filter is applied', () => {
    expect(compute(projects, idx, closed, 1200, 2026, { pm: 'Pat' }).t).toBe(0)
  })
  it('totals forecast per list', () => {
    expect(projTotals(idx, [{ id: 'a' }], 2026, closed).forecast).toBe(210)
  })
})

describe('work at risk', () => {
  it('flags overdue WAR end dates', () => {
    const rows = warList([project('w', { war: true, war_since: '2020-01-01', war_end: '2020-02-01' })], indexRevenue([]), Array(12).fill(false), 2026)
    expect(rows[0].urgency).toBe('overdue')
  })
})

describe('format', () => {
  it('formats money, percentages and parses numbers', () => {
    expect(money(1_250_000)).toBe('$1.25M')
    expect(money(12_500)).toBe('$12.5K')
    expect(pct1(0.425)).toBe('42.5%')
    expect(num('$(1,200)')).toBe(-1200)
    expect(num('')).toBeNull()
  })
})
