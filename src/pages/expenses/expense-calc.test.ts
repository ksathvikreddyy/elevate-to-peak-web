import { describe, expect, it } from 'vitest'

import { expenseStatus, expenseSummary } from './expense-calc'

const base = { revenue_realized: false, revenue_in_tableau: false, invoiced: false, planned_invoice_month: null }

describe('expenseStatus', () => {
  it('takes the first matching flag', () => {
    expect(expenseStatus({ ...base, invoiced: true, revenue_in_tableau: true, revenue_realized: true })).toBe('realized')
    expect(expenseStatus({ ...base, invoiced: true, revenue_in_tableau: true })).toBe('tableau')
    expect(expenseStatus({ ...base, invoiced: true, planned_invoice_month: '2020-01-01' })).toBe('invoiced')
  })
  it('is overdue only when the planned month is before the current month', () => {
    expect(expenseStatus({ ...base, planned_invoice_month: '2026-11-01' }, '2026-12-04')).toBe('overdue')
    expect(expenseStatus({ ...base, planned_invoice_month: '2026-12-01' }, '2026-12-04')).toBe('todo')
    expect(expenseStatus(base, '2026-12-04')).toBe('todo')
  })
})

describe('expenseSummary', () => {
  it('sums totals, pending and realized amounts and groups by status', () => {
    const s = expenseSummary([
      { total: 100, amount_to_invoice: 120, invoiced: false, revenue_realized: false, status: 'overdue' },
      { total: 50, amount_to_invoice: 50, invoiced: true, revenue_realized: true, status: 'realized' },
      { total: 10, amount_to_invoice: 10, invoiced: false, revenue_realized: false, status: 'todo' },
    ])
    expect(s).toMatchObject({ count: 3, total: 160, toInvoice: 180, pending: 130, overdue: 1, realized: 50 })
    expect(s.byStatus.find((b) => b.key === 'overdue')).toMatchObject({ amount: 120, count: 1 })
    expect(s.byStatus.find((b) => b.key === 'invoiced')).toMatchObject({ amount: 0, count: 0 })
  })
})
