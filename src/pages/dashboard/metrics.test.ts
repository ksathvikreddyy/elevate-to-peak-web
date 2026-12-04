import { describe, expect, it } from 'vitest'

import { indexFiscal } from '@/domain/calendar'
import { compute, indexRevenue } from '@/domain/revenue'
import type { FiscalMonth, Project, ProjectRole, RevenueMonth } from '@/domain/types'
import {
  bestMonth,
  filterOptions,
  growth,
  headcount,
  neededSeries,
  newWins,
  pathSeries,
  pipelineRows,
  ranking,
  reportFileName,
  stageSummary,
  vsLastYear,
} from './metrics'
import { buildReport } from './report'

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
const role = (project_id: string, headcount: number): ProjectRole => ({
  id: `${project_id}-${headcount}`, project_id, role: 'Dev', headcount, rate: 30, hours_per_day: 8, start_date: null, end_date: null,
  sort_order: 0, created_at: '', created_by: null, updated_at: '', updated_by: null,
})
const closedThrough = (n: number) => Array.from({ length: 12 }, (_, i) => i < n)

const projects = [
  project('a', { name: 'Alpha', account: 'Big Co', pm_name: 'Pat', won_at: '2026-02-10T09:00:00Z' }),
  project('b', { name: 'Beta', customer_name: 'Small Co', pm_name: 'Lee', sr_manager_name: 'Kim' }),
  project('p', { name: 'Deal', status: 'Pipeline', stage: 'Negotiating', win_prob: null }),
  project('w', { name: 'Gone', status: 'Closed', stage: 'Wash' }),
]
const rows = [
  // a: 100 projected each month, actual 120 in Jan and Feb; last year 50 actual each month
  ...Array.from({ length: 12 }, (_, i) => rev('a', `2026-${String(i + 1).padStart(2, '0')}-01`, { projected: 100, actual: i < 2 ? 120 : null })),
  ...Array.from({ length: 12 }, (_, i) => rev('a', `2025-${String(i + 1).padStart(2, '0')}-01`, { actual: 50 })),
  // b: 300 projected each month, actual 200 in Jan and Feb; last year 400 actual each month
  ...Array.from({ length: 12 }, (_, i) => rev('b', `2026-${String(i + 1).padStart(2, '0')}-01`, { projected: 300, actual: i < 2 ? 200 : null })),
  ...Array.from({ length: 12 }, (_, i) => rev('b', `2025-${String(i + 1).padStart(2, '0')}-01`, { actual: 400 })),
  rev('p', '2026-06-01', { projected: 1000 }),
  rev('p', '2027-01-01', { projected: 500 }),
  rev('w', '2026-06-01', { projected: 9999 }),
]
const idx = indexRevenue(rows)
const closed = closedThrough(2)
const D = compute(projects, idx, closed, 6000, 2026)

describe('dashboard metrics', () => {
  it('limits filter options to confirmed projects and the project list to the chosen customer', () => {
    const o = filterOptions(projects, 'Big Co')
    expect(o.accounts).toEqual(['Big Co', 'Small Co'])
    expect(o.projects).toEqual([['a', 'Alpha']])
    expect(o.pms).toEqual(['Lee', 'Pat'])
  })

  it('compares with the same closed months last year and finds the best month', () => {
    // actual 640 vs last year 900 over Jan–Feb
    expect(vsLastYear(D)).toBeCloseTo((640 / 900 - 1) * 100)
    expect(bestMonth(D)).toBe(0)
    expect(bestMonth(compute(projects, idx, closedThrough(0), 0, 2026))).toBe(-1)
  })

  it('builds cumulative path and needed run-rate for open months only', () => {
    const path = pathSeries(D)
    expect(path[1]).toEqual({ month: 'Feb', actual: 640, forecast: 640, target: 1000 })
    expect(path[2].actual).toBeNull()
    expect(path[11].forecast).toBe(640 + 10 * 400)
    const need = neededSeries(D)
    expect(need).toHaveLength(10)
    // need = (6000 - 640) / 10 = 536 -> 136 short of the 400 projected
    expect(need[0]).toEqual({ month: 'Mar', projected: 400, shortfall: 136 })
  })

  it('ranks by forecast with shares and splits growth into growing and declining', () => {
    const r = ranking(D, 'account')
    expect(r.map((o) => o.label)).toEqual(['Small Co', 'Big Co'])
    expect(r[0].share + r[1].share).toBeCloseTo(1)
    const yoy = growth(D, 'account', 'yoy')
    expect(yoy.up.map((o) => o.label)).toEqual(['Big Co'])
    expect(yoy.down[0]).toMatchObject({ label: 'Small Co', d: 400 + 3000 - 4800 })
    // last month (Feb) vs the one before (Jan): no change, so nothing moves
    expect(growth(D, 'account', 'mom').up).toHaveLength(0)
  })

  it('lists new wins and open pipeline with default win probability, excluding washed deals', () => {
    const wins = newWins(projects, idx, closed, 2026, new Map([['a', [role('a', 2), role('a', 3)]]]))
    expect(wins).toHaveLength(1)
    expect(wins[0]).toMatchObject({ fy: 240 + 1000, nx: 0, team: 5 })
    const pipe = pipelineRows(projects, idx, closed, 2026)
    expect(pipe.map((r) => r.p.id)).toEqual(['p'])
    expect(pipe[0]).toMatchObject({ stage: 'Negotiating', prob: 75, fy: 1000, nx: 500 })
    expect(stageSummary(pipe).find((s) => s.stage === 'Negotiating')).toMatchObject({ n: 1, value: 1500, weighted: 1125 })
  })

  it('falls back to the entered headcount and builds a safe file name', () => {
    expect(headcount(project('x', { resources: 4 }), new Map())).toBe(4)
    expect(reportFileName('SAS India: Revenue / Status ', 2026, '2026-12-04')).toBe('SAS-India-Revenue-Status-FY2026-2026-12-04.pptx')
    expect(reportFileName('***', 2026, '2026-12-04')).toBe('Report-FY2026-2026-12-04.pptx')
  })
})

describe('management report', () => {
  it('builds a PowerPoint with every section', async () => {
    const fi = indexFiscal(
      ['2026-01-01', '2026-02-01'].map(
        (month): FiscalMonth => ({ month, period_start: null, period_end: null, proforma_date: null, vital_date: null, customer_date: null, closed_at: '2026-03-05T00:00:00Z', closed_by: null }),
      ),
    )
    const blob = await buildReport({
      projects: [...projects, project('r', { name: 'Risky', war: true, war_since: '2026-01-01' })],
      idx,
      fi,
      targets: [{ year: 2026, amount: 6000 }],
      roles: new Map(),
      year: 2026,
      title: 'Test deck',
      subtitle: 'Review',
      sections: { customers: true, wins: true, pipeline: true, risks: true },
    })
    expect(blob.size).toBeGreaterThan(50_000)
  }, 30_000)
})
