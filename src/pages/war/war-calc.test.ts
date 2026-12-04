import { describe, expect, it } from 'vitest'

import type { WarItem } from '@/domain/delivery'
import type { Project } from '@/domain/types'
import { filterWar, warSummary } from './war-calc'

const item = (name: string, patch: Partial<WarItem>): WarItem => ({
  project: { name, customer_name: 'Acme', ps_id: `PS-${name}`, sr_manager_name: 'Sam' } as Project,
  since: null,
  end: null,
  days: null,
  left: null,
  urgency: 'none',
  label: '',
  fy: 0,
  rem: 0,
  ...patch,
})

const items = [
  item('alpha', { days: 30, urgency: 'overdue', fy: 100, rem: 40 }),
  item('beta', { days: 90, urgency: 'soon', fy: 50, rem: 50 }),
  item('gamma', { urgency: 'none', fy: 10 }),
]

describe('warSummary', () => {
  it('averages days only over projects with a WAR start date', () => {
    expect(warSummary(items)).toEqual({ count: 3, fy: 160, rem: 90, avgDays: 60, maxDays: 90, overdue: 1, noEnd: 1 })
  })
  it('handles an empty list', () => {
    expect(warSummary([])).toMatchObject({ count: 0, avgDays: null, maxDays: 0 })
  })
})

describe('filterWar', () => {
  it('filters by urgency and search text', () => {
    expect(filterWar(items, 'soon', '').map((r) => r.project.name)).toEqual(['beta'])
    expect(filterWar(items, 'all', 'ps-gam').map((r) => r.project.name)).toEqual(['gamma'])
    expect(filterWar(items, 'overdue', 'beta')).toEqual([])
  })
})
