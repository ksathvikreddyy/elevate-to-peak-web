import type { Project } from './types'
import type { RevenueIndex } from './revenue'
import { TODAY, daysBetween, fmtDate, sum } from './format'
import { vals } from './revenue'

export type WarUrgency = 'overdue' | 'soon' | 'ok' | 'none'

/** Projects in Work at Risk with days at risk, urgency and revenue still to bill (APP-CONTEXT §4.5). */
export function warList(projects: Project[], idx: RevenueIndex, closed: boolean[], year: number) {
  const today = TODAY()
  return projects
    .filter((p) => p.war)
    .map((p) => {
      const since = p.war_since
      const end = p.war_end
      const days = since ? daysBetween(since, today) : null
      const left = end ? daysBetween(today, end) : null
      const urgency: WarUrgency = !end ? 'none' : left! < 0 ? 'overdue' : left! <= 14 ? 'soon' : 'ok'
      const label =
        urgency === 'none'
          ? 'No WAR end date'
          : urgency === 'overdue'
            ? `Overdue ${-left!} day${left === -1 ? '' : 's'}`
            : urgency === 'soon'
              ? `Ends in ${left} day${left === 1 ? '' : 's'}`
              : `Ends ${fmtDate(end)}`
      const pr = vals(idx, p.id, year, 'proj')
      const ac = vals(idx, p.id, year, 'act')
      const fy = sum(pr.map((v, i) => (closed[i] ? ac[i] : v)))
      const rem = sum(pr.map((v, i) => (closed[i] ? 0 : v)))
      return { project: p, since, end, days, left, urgency, label, fy, rem }
    })
    .sort((a, b) => (a.left ?? 9999) - (b.left ?? 9999))
}
export type WarItem = ReturnType<typeof warList>[number]
