import { TODAY, sum } from '@/domain/format'
import { EXPENSE_STATUSES, type Expense, type ExpenseStatus } from '@/domain/types'

export interface StatusInput {
  revenue_realized: boolean
  revenue_in_tableau: boolean
  invoiced: boolean
  planned_invoice_month: string | null
}

/** Same rule as v_expenses.status (APP-CONTEXT §4.6), first match wins. Used to preview unsaved forms. */
export function expenseStatus(e: StatusInput, today = TODAY()): ExpenseStatus {
  if (e.revenue_realized) return 'realized'
  if (e.revenue_in_tableau) return 'tableau'
  if (e.invoiced) return 'invoiced'
  if (e.planned_invoice_month && e.planned_invoice_month < `${today.slice(0, 7)}-01`) return 'overdue'
  return 'todo'
}

type SummaryRow = Pick<Expense, 'total' | 'amount_to_invoice' | 'invoiced' | 'revenue_realized' | 'status'>

/** Headline figures and per-status totals (amount to invoice) for the Expenses page. */
export function expenseSummary(rows: SummaryRow[]) {
  const toInvoice = (list: SummaryRow[]) => sum(list.map((e) => e.amount_to_invoice))
  return {
    count: rows.length,
    total: sum(rows.map((e) => e.total)),
    toInvoice: toInvoice(rows),
    pending: toInvoice(rows.filter((e) => !e.invoiced)),
    overdue: rows.filter((e) => e.status === 'overdue').length,
    realized: toInvoice(rows.filter((e) => e.revenue_realized)),
    byStatus: EXPENSE_STATUSES.map(({ key, label }) => {
      const list = rows.filter((e) => e.status === key)
      return { key, label, amount: toInvoice(list), count: list.length }
    }),
  }
}
