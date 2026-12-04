import { describe, expect, it } from 'vitest'

import { indexRevenue } from '@/domain/revenue'
import type { RevenueMonth } from '@/domain/types'
import {
  actualChanges,
  actualMonths,
  actualStatus,
  cellKey,
  closeWarning,
  effectiveProjection,
  projectionChanges,
  projectionColumnTotals,
  projectionSaves,
  stageActual,
  stageProjection,
} from './revenue-grid'

const rev = (project_id: string, month: string, patch: Partial<RevenueMonth> = {}): RevenueMonth => ({
  project_id, month, projected: null, projected_override: null, actual: null, gp_pct: null,
  created_at: '', created_by: null, updated_at: '', updated_by: null, ...patch,
})
const idx = indexRevenue([
  rev('a', '2026-01-01', { projected: 100, actual: 90, gp_pct: 0.4 }),
  rev('a', '2026-02-01', { projected: 100, projected_override: 120 }),
  rev('a', '2026-03-01', { projected: 100 }),
  rev('b', '2026-01-01', { projected: 50, actual: 50 }),
])
const closed = [true, ...Array<boolean>(11).fill(false)]

describe('projection edits', () => {
  it('stages real changes and drops no-op edits', () => {
    let e = stageProjection({}, idx, 2026, 'a', 2, 100)
    expect(e).toEqual({})
    e = stageProjection(e, idx, 2026, 'a', 2, 150)
    expect(e).toEqual({ [cellKey('a', 2)]: 150 })
    e = stageProjection(e, idx, 2026, 'a', 2, 100)
    expect(e).toEqual({})
    // clearing a month without override changes nothing
    expect(stageProjection({}, idx, 2026, 'a', 2, null)).toEqual({})
    // clearing an override returns to the calculated value
    expect(stageProjection({}, idx, 2026, 'a', 1, null)).toEqual({ [cellKey('a', 1)]: null })
    expect(stageProjection({}, idx, 2026, 'a', 1, 120)).toEqual({})
  })

  it('computes effective values, changes and save payloads', () => {
    const e = { [cellKey('a', 1)]: null, [cellKey('a', 2)]: 150, [cellKey('c', 4)]: 10 }
    expect(effectiveProjection(e, idx, 2026, 'a', 1)).toBe(100)
    expect(effectiveProjection(e, idx, 2026, 'a', 2)).toBe(150)
    expect(effectiveProjection({}, idx, 2026, 'a', 1)).toBe(120)
    const changes = projectionChanges(e, idx, 2026)
    expect(changes.find((c) => c.i === 1)).toMatchObject({ current: 120, next: 100, cleared: true })
    const saves = projectionSaves(changes, 2026)
    expect(saves.get('a')).toEqual([
      { month: '2026-02-01', projected: 100, projected_override: null },
      { month: '2026-03-01', projected: 100, projected_override: 150 },
    ])
    expect(saves.get('c')).toEqual([{ month: '2026-05-01', projected: null, projected_override: 10 }])
  })

  it('totals actuals for closed months and edited projections otherwise', () => {
    const t = projectionColumnTotals([{ id: 'a' }, { id: 'b' }], idx, 2026, closed, { [cellKey('a', 2)]: 150 })
    expect(t.slice(0, 4)).toEqual([140, 120, 150, 0])
  })
})

describe('actuals', () => {
  it('classifies status over closed months', () => {
    expect(actualStatus(idx, 'a', 2026, closed)).toMatchObject({ k: 'below', A: 90, P: 100 })
    expect(actualStatus(idx, 'b', 2026, closed).k).toBe('ontrack')
    expect(actualStatus(idx, 'a', 2026, Array(12).fill(false)).k).toBe('none')
    const twoClosed = [true, true, ...Array<boolean>(10).fill(false)]
    expect(actualStatus(idx, 'b', 2026, twoClosed).k).toBe('ontrack')
    expect(actualStatus(idx, 'a', 2026, [false, true, ...Array<boolean>(10).fill(false)]).k).toBe('missing')
  })

  it('warns before closing an empty or low month', () => {
    expect(closeWarning(false, 0, 100)).toBe('no-actuals')
    expect(closeWarning(true, 60, 100)).toBe('low')
    expect(closeWarning(true, 70, 100)).toBeNull()
    expect(closeWarning(true, 10, 0)).toBeNull()
  })

  it('adds the next open month while editing', () => {
    expect(actualMonths(closed, false)).toEqual([0])
    expect(actualMonths(closed, true)).toEqual([0, 1])
    expect(actualMonths(Array(12).fill(false), true)).toEqual([0])
    expect(actualMonths(Array(12).fill(true), true)).toHaveLength(12)
  })

  it('stages actual and GP edits and saves both values', () => {
    let e = stageActual({}, idx, 2026, 'a', 0, 'gp', 0.425)
    e = stageActual(e, idx, 2026, 'a', 1, 'actual', 110)
    expect(actualChanges(e, idx, 2026)).toEqual([
      { project_id: 'a', month: '2026-01-01', actual: 90, gp_pct: 0.425, i: 0, currentActual: 90, currentGp: 0.4 },
      { project_id: 'a', month: '2026-02-01', actual: 110, gp_pct: null, i: 1, currentActual: null, currentGp: null },
    ])
    e = stageActual(e, idx, 2026, 'a', 0, 'gp', 0.4)
    expect(Object.keys(e)).toEqual([cellKey('a', 1)])
  })
})
