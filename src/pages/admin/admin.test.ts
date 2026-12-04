import { describe, expect, it } from 'vitest'

import { fiscalCalendar, indexFiscal } from '@/domain/calendar'
import type { FiscalMonth, Project, RevenueMonth } from '@/domain/types'
import {
  changedMonths,
  draftOf,
  looksLikeSeveralPeople,
  periodErrors,
  periodOn,
  projectsByCustomer,
  projectsByPerson,
  stagedIndex,
  targetYears,
} from './admin'

const fiscal = (month: string, patch: Partial<FiscalMonth> = {}): FiscalMonth => ({
  month, period_start: null, period_end: null, proforma_date: null, vital_date: null, customer_date: null, closed_at: null, closed_by: null, ...patch,
})
type P = Pick<Project, 'customer_id' | 'status' | 'stage' | 'pm_id' | 'sr_manager_id'>
const proj = (patch: Partial<P>): P => ({ customer_id: 'c1', status: 'Confirmed', stage: null, pm_id: null, sr_manager_id: null, ...patch })

describe('project counts', () => {
  it('counts projects and active projects per customer', () => {
    const m = projectsByCustomer([
      proj({}),
      proj({ status: 'Closed' }),
      proj({ status: 'Pipeline', stage: 'Proposing' }),
      proj({ status: 'On hold' }),
      proj({ customer_id: 'c2', status: 'Confirmed', stage: 'Wash' }),
    ])
    expect(m.get('c1')).toEqual({ total: 4, active: 2 })
    expect(m.get('c2')).toEqual({ total: 1, active: 0 })
  })

  it('counts PM / Sr. manager roles and distinct projects per person', () => {
    const m = projectsByPerson([proj({ pm_id: 'a', sr_manager_id: 'b' }), proj({ pm_id: 'a', sr_manager_id: 'a' }), proj({ sr_manager_id: 'b' })])
    expect(m.get('a')).toEqual({ pm: 2, sr: 1, any: 2 })
    expect(m.get('b')).toEqual({ pm: 0, sr: 2, any: 2 })
  })
})

describe('looksLikeSeveralPeople', () => {
  it('flags combined names only', () => {
    for (const n of ['Asha / Ravi', 'A & B', 'Smith, John', 'Asha and Ravi']) expect(looksLikeSeveralPeople(n)).toBe(true)
    for (const n of ['Anand Kumar', 'Sandeep', 'Alexandra Andersen']) expect(looksLikeSeveralPeople(n)).toBe(false)
  })
})

describe('billing calendar editing', () => {
  const fi = indexFiscal([fiscal('2026-03-01', { period_start: '2026-03-01', period_end: '2026-03-31', vital_date: '2026-04-02' })])

  it('saves only months whose dates changed, empty as null', () => {
    const drafts = {
      '2026-03-01': { ...draftOf(fi.get('2026-03-01')), period_start: '', period_end: '' },
      '2026-04-01': draftOf(undefined),
      '2026-05-01': { ...draftOf(undefined), proforma_date: '2026-05-28' },
    }
    const none = { period_start: null, period_end: null, proforma_date: null, vital_date: null, customer_date: null }
    expect(changedMonths(fi, drafts)).toEqual([
      { ...none, month: '2026-03-01', vital_date: '2026-04-02' },
      { ...none, month: '2026-05-01', proforma_date: '2026-05-28' },
    ])
  })

  it('previews staged dates and flags periods that end before they start', () => {
    const staged = stagedIndex(fi, { '2026-04-01': { ...draftOf(undefined), period_end: '2026-03-20' } })
    const rows = fiscalCalendar(staged, 2026)
    expect(rows[3]).toMatchObject({ start: '2026-04-01', end: '2026-03-20', source: 'finance' })
    expect(periodErrors(rows)).toEqual({ '2026-04-01': 'The period ends before it starts.' })
    expect(periodErrors(fiscalCalendar(fi, 2026))).toEqual({})
  })

  it('finds the period containing a date, including late December', () => {
    expect(periodOn(fi, '2026-03-15')?.month).toBe('2026-03-01')
    // Dec 2026 ends on Sat 26 Dec, so the 30th is in the January 2027 period
    expect(periodOn(fi, '2026-12-30')?.month).toBe('2027-01-01')
  })
})

describe('targetYears', () => {
  it('merges revenue, target, current and next year, newest first', () => {
    const cy = new Date().getFullYear()
    const rows = [{ month: `${cy - 2}-05-01` } as RevenueMonth]
    expect(targetYears(rows, [{ year: cy + 4, amount: 1 }], cy)).toEqual([cy + 4, cy + 1, cy, cy - 2])
  })
})
