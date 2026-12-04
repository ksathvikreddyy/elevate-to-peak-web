import type { Project } from '@/domain/types'
import { includesText, sum } from '@/domain/format'
import { isPipe } from '@/domain/revenue'

/** Projects list: filters and headline numbers. */

export interface ProjectFilters {
  q: string
  type: string
  status: string
  srManager: string
  pm: string
}

export function filterProjects(projects: Project[], f: ProjectFilters) {
  return projects
    .filter(
      (p) =>
        (!f.type || p.type === f.type) &&
        (!f.status || p.status === f.status) &&
        (!f.srManager || p.sr_manager_name === f.srManager) &&
        (!f.pm || p.pm_name === f.pm) &&
        includesText(f.q.trim(), p.name, p.customer_name, p.account, p.opp_id, p.ps_id, p.pm_name, p.sr_manager_name),
    )
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
}

/** Active = not closed and not pipeline. */
export function projectKpis(projects: Project[]) {
  const active = projects.filter((p) => p.status !== 'Closed' && !isPipe(p))
  return {
    active: active.length,
    closed: projects.filter((p) => p.status === 'Closed').length,
    pipeline: projects.filter(isPipe).length,
    resources: sum(active.map((p) => p.resources_effective)),
    pms: new Set(active.map((p) => p.pm_id).filter(Boolean)).size,
    tm: active.filter((p) => p.type === 'T&M').length,
    fixed: active.filter((p) => p.type === 'Fixed fee').length,
    missingPsId: active.filter((p) => !p.ps_id).length,
  }
}

/** Status label with the stage for open pipeline records. */
export const statusLabel = (p: Pick<Project, 'status' | 'stage'>) =>
  isPipe(p) && p.stage ? `${p.status} · ${p.stage}` : p.status
