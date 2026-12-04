import { describe, expect, it } from 'vitest'

import { indexFiscal } from '@/domain/calendar'
import { indexRevenue } from '@/domain/revenue'
import type { Project, RevenueMonth } from '@/domain/types'
import {
  draftFromProject,
  initialOverrides,
  previewMonths,
  projectValues,
  roleDraft,
  toRoleInputs,
  validateDraft,
  withStage,
  withStatus,
  type ProjectDraft,
} from './form'
import { filterProjects, projectKpis } from './list'
import { byAccount, pipelineOutlook, probOf, stageOf, stageTotals } from './pipeline'

const rev = (project_id: string, month: string, patch: Partial<RevenueMonth> = {}): RevenueMonth => ({
  project_id, month, projected: null, projected_override: null, actual: null, gp_pct: null,
  created_at: '', created_by: null, updated_at: '', updated_by: null, ...patch,
})
const project = (id: string, patch: Partial<Project> = {}): Project => ({
  id, name: id, status: 'Confirmed', stage: null, type: 'T&M', customer_id: 'c', customer_name: 'Acme', account: 'Acme',
  pm_id: 'pm', pm_name: 'Pat', sr_manager_id: 'sm', sr_manager_name: 'Sam', ps_id: null, opp_id: null, win_prob: null,
  delivery_model: null, start_date: null, end_date: null, resources: null, resources_effective: null, role_count: null,
  value: null, close_date: null, delivery_locs: [], war: false, war_since: null, war_end: null, war_days: null,
  war_days_left: null, war_urgency: null, won_at: null, washed_at: null, notes: null, is_confirmed: true,
  created_at: '', created_by: null, updated_at: '', updated_by: null, ...patch,
})
const valid = (patch: Partial<ProjectDraft> = {}): ProjectDraft => ({
  ...draftFromProject(undefined),
  name: 'Engine',
  customer_id: 'c',
  pm_id: 'pm',
  sr_manager_id: 'sm',
  ...patch,
})
const fi = indexFiscal([])

describe('project form', () => {
  it('starts a pipeline record at Proposing with 25 %', () => {
    const d = draftFromProject(undefined, true)
    expect([d.status, d.stage, d.win_prob]).toEqual(['Pipeline', 'Proposing', 25])
  })

  it('moves to Proposing when switching to Pipeline without an open stage, and stage sets the default probability', () => {
    const d = withStatus(valid({ stage: 'Won', win_prob: 100 }), 'Pipeline')
    expect([d.stage, d.win_prob]).toEqual(['Proposing', 25])
    expect(withStage(d, 'Negotiating').win_prob).toBe(75)
    expect(withStage({ ...d, win_prob: 40 }, 'Won').win_prob).toBe(40)
  })

  it('validates required fields, formats, uniqueness, WAR and roles', () => {
    expect(validateDraft(valid(), [], [], null)).toEqual({})
    const empty = validateDraft(draftFromProject(undefined), [], [], null)
    expect(Object.keys(empty).sort()).toEqual(['customer_id', 'name', 'pm_id', 'sr_manager_id'])
    const others = [{ id: 'x', ps_id: '592060', opp_id: 'O-1234567' }]
    expect(validateDraft(valid({ opp_id: 'O-12' }), [], others, null).opp_id).toMatch(/format/)
    expect(validateDraft(valid({ opp_id: 'o-1234567' }), [], others, null).opp_id).toMatch(/Another/)
    expect(validateDraft(valid({ opp_id: 'o-1234567' }), [], others, 'x').opp_id).toBeUndefined()
    expect(validateDraft(valid({ ps_id: '0592060' }), [], others, null).ps_id).toMatch(/leading zeros/)
    expect(validateDraft(valid({ ps_id: '592060' }), [], others, null).ps_id).toMatch(/Another/)
    expect(validateDraft(valid({ war: true }), [], [], null).war_end).toBeDefined()
    expect(validateDraft(valid({ resources: '2.5' }), [], [], null).resources).toBeDefined()
    const blank = roleDraft()
    const partial = { ...roleDraft(), role: 'Engineer' }
    const reversed = { ...roleDraft({ role: 'Lead', rate: 30, start_date: '2026-03-01', end_date: '2026-02-01' }) }
    const e = validateDraft(valid(), [blank, partial, reversed], [], null)
    expect(e[`role:${blank.key}`]).toBeUndefined()
    expect(e[`role:${partial.key}`]).toMatch(/Complete/)
    expect(e[`role:${reversed.key}`]).toMatch(/before/)
  })

  it('saves Won / Wash as Confirmed / Closed and keeps win_prob for non-pipeline records', () => {
    const won = projectValues(valid({ status: 'Pipeline', stage: 'Won', win_prob: 75 }), undefined)
    expect([won.status, won.stage, won.win_prob]).toEqual(['Confirmed', 'Won', 100])
    const wash = projectValues(valid({ status: 'Pipeline', stage: 'Wash' }), undefined)
    expect([wash.status, wash.win_prob]).toEqual(['Closed', 0])
    const open = projectValues(valid({ status: 'Pipeline', stage: 'Solutioning', win_prob: 40 }), undefined)
    expect([open.status, open.win_prob]).toEqual(['Pipeline', 40])
    const conf = projectValues(valid({ status: 'Confirmed', stage: 'Won', win_prob: 10 }), { win_prob: 100 })
    expect(conf.win_prob).toBe(100)
    expect(projectValues(valid({ status: 'Confirmed', stage: 'Wash' }), undefined).stage).toBeNull()
    expect(projectValues(valid({ opp_id: ' o-1234567 ', type: 'T&M', delivery_model: 'India' }), undefined)).toMatchObject({
      opp_id: 'O-1234567',
      delivery_model: null,
      ps_id: null,
    })
  })

  it('ignores untouched role rows and normalises hours per day', () => {
    const rows = [roleDraft(), { ...roleDraft({ role: 'Dev', rate: 30, start_date: '2026-03-02', end_date: '2026-03-06' }), hours_per_day: '40' }]
    expect(toRoleInputs(rows)).toEqual([{ role: 'Dev', headcount: 1, rate: 30, hours_per_day: 8, start_date: '2026-03-02', end_date: '2026-03-06' }])
  })

  it('previews roles, overrides, kept projections and locked actuals', () => {
    const current = indexRevenue([
      rev('p', '2025-12-01', { actual: 800 }),
      rev('p', '2026-01-01', { actual: 900, projected: 1000 }),
      rev('p', '2026-02-01', { projected: 500 }),
      rev('p', '2026-04-01', { projected: 700, projected_override: 650 }),
    ]).get('p')
    const roles = [
      { role: 'Dev', headcount: 1, rate: 10, hours_per_day: 8, start_date: '2026-01-05', end_date: '2026-01-09' },
      { role: 'Dev', headcount: 1, rate: 10, hours_per_day: 8, start_date: '2026-03-02', end_date: '2026-03-06' },
    ]
    const overrides = initialOverrides(current)
    expect(overrides).toEqual({ '2026-04-01': 650 })
    const prev = previewMonths(current, [], roles, overrides, fi)
    expect(prev.map((m) => [m.month, m.value, m.actual != null])).toEqual([
      ['2026-01-01', 900, true],
      ['2026-02-01', 500, false],
      ['2026-03-01', 400, false],
      ['2026-04-01', 650, false],
    ])
    // A month that only came from the old roles is cleared.
    expect(previewMonths(current, roles, [], {}, fi).some((m) => m.month === '2026-03-01')).toBe(false)
  })
})

describe('pipeline', () => {
  const projects = [
    project('c1'),
    project('p1', { status: 'Pipeline', stage: 'Proposing', win_prob: null, account: 'Beta' }),
    project('p2', { status: 'Pipeline', stage: 'Negotiating', win_prob: 50 }),
    project('w', { status: 'Closed', stage: 'Wash' }),
  ]
  const idx = indexRevenue([
    rev('c1', '2026-01-01', { projected: 100, actual: 90 }),
    rev('c1', '2026-02-01', { projected: 200 }),
    rev('p1', '2026-01-01', { projected: 1000 }),
    rev('p1', '2026-02-01', { projected: 400 }),
    rev('p1', '2027-01-01', { projected: 300 }),
    rev('p2', '2026-02-01', { projected: 1000 }),
    rev('w', '2026-02-01', { projected: 5000 }),
  ])
  const closed = [true, ...Array<boolean>(11).fill(false)]
  const o = pipelineOutlook(projects, idx, closed, 2026)

  it('defaults stage and probability', () => {
    expect(stageOf({ stage: null })).toBe('Proposing')
    expect(stageOf({ stage: 'Won' })).toBe('Proposing')
    expect(probOf({ stage: 'Solutioning', win_prob: null })).toBe(50)
    expect(probOf({ stage: 'Solutioning', win_prob: 10 })).toBe(10)
  })

  it('splits confirmed (actuals of closed months) and pipeline of open months', () => {
    expect(o.C.slice(0, 2)).toEqual([90, 200])
    expect(o.P.slice(0, 2)).toEqual([0, 1400])
    expect(o.fyW).toBe(400 * 0.25 + 1000 * 0.5)
    expect(o.rows.get('p1')).toEqual({ rem: 400, nx: 300, weighted: 100 })
  })

  it('totals by stage and account', () => {
    expect(stageTotals(o).map((s) => [s.stage, s.count, s.rem])).toEqual([
      ['Proposing', 1, 400],
      ['Solutioning', 0, 0],
      ['Negotiating', 1, 1000],
    ])
    expect(byAccount(o.pipe, o)).toEqual([
      { account: 'Acme', rem: 1000, nx: 0, count: 1 },
      { account: 'Beta', rem: 400, nx: 300, count: 1 },
    ])
  })
})

describe('projects list', () => {
  const list = [
    project('a', { updated_at: '2026-01-01', ps_id: '1', resources_effective: 3 }),
    project('b', { updated_at: '2026-03-01', type: 'Fixed fee', resources_effective: 2, pm_name: 'Kim' }),
    project('c', { updated_at: '2026-02-01', status: 'Closed' }),
    project('d', { updated_at: '2026-02-02', status: 'Pipeline', stage: 'Proposing' }),
  ]

  it('filters, searches and sorts by last change', () => {
    const f = { q: '', type: '', status: '', srManager: '', pm: '' }
    expect(filterProjects(list, f).map((p) => p.id)).toEqual(['b', 'd', 'c', 'a'])
    expect(filterProjects(list, { ...f, q: 'kim' }).map((p) => p.id)).toEqual(['b'])
    expect(filterProjects(list, { ...f, status: 'Closed' }).map((p) => p.id)).toEqual(['c'])
  })

  it('counts active projects, resources and missing PS IDs', () => {
    expect(projectKpis(list)).toEqual({ active: 2, closed: 1, pipeline: 1, resources: 5, pms: 1, tm: 1, fixed: 1, missingPsId: 1 })
  })
})
