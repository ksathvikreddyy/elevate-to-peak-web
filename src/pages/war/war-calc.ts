import { includesText, sum } from '@/domain/format'
import type { WarItem } from '@/domain/delivery'

export type WarFilter = 'all' | 'overdue' | 'soon' | 'none'

/** KPI figures for the Work at risk page. avgDays counts only projects with a WAR start date. */
export function warSummary(items: WarItem[]) {
  const dated = items.flatMap((r) => (r.days == null ? [] : [r.days]))
  return {
    count: items.length,
    fy: sum(items.map((r) => r.fy)),
    rem: sum(items.map((r) => r.rem)),
    avgDays: dated.length ? Math.round(sum(dated) / dated.length) : null,
    maxDays: dated.length ? Math.max(...dated) : 0,
    overdue: items.filter((r) => r.urgency === 'overdue').length,
    noEnd: items.filter((r) => r.urgency === 'none').length,
  }
}

export function filterWar(items: WarItem[], filter: WarFilter, q: string) {
  return items.filter(
    (r) =>
      (filter === 'all' || r.urgency === filter) &&
      includesText(q, r.project.name, r.project.customer_name, r.project.ps_id, r.project.sr_manager_name),
  )
}
