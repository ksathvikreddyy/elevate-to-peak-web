import { MONTH_INDEXES, sum } from '@/domain/format'
import { accountOf, isConfirmed, isPipe, vals, type RevenueIndex } from '@/domain/revenue'
import { OPEN_STAGES, defaultProb, type PipelineStage, type Project } from '@/domain/types'

/** Pipeline numbers (APP-CONTEXT §4.4). */

/** Open stage of a pipeline record; anything else is treated as Proposing. */
export const stageOf = (p: Pick<Project, 'stage'>): PipelineStage =>
  p.stage && OPEN_STAGES.some((s) => s.stage === p.stage) ? p.stage : 'Proposing'

/** Win probability in percent, defaulting from the stage. */
export const probOf = (p: Pick<Project, 'stage' | 'win_prob'>) => p.win_prob ?? defaultProb(p.stage)

export interface PipelineRow {
  /** Effective projection of the year's open months. */
  rem: number
  /** Effective projection of the next year. */
  nx: number
  /** rem × win probability. */
  weighted: number
}

/**
 * Per month of the year: C = confirmed (actual for closed months, projection for open months),
 * P = pipeline projection of open months, W = P weighted by win probability. Plus per-opportunity totals.
 */
export function pipelineOutlook(projects: Project[], idx: RevenueIndex, closed: boolean[], year: number) {
  const pipe = projects.filter(isPipe)
  const C = Array<number>(12).fill(0)
  const P = Array<number>(12).fill(0)
  const W = Array<number>(12).fill(0)
  for (const p of projects.filter(isConfirmed)) {
    const pr = vals(idx, p.id, year, 'proj')
    const ac = vals(idx, p.id, year, 'act')
    for (const i of MONTH_INDEXES) C[i] += (closed[i] ? ac[i] : pr[i]) || 0
  }
  const rows = new Map<string, PipelineRow>()
  for (const p of pipe) {
    const pr = vals(idx, p.id, year, 'proj')
    const prob = probOf(p) / 100
    let rem = 0
    for (const i of MONTH_INDEXES) {
      if (closed[i]) continue
      const v = pr[i] || 0
      rem += v
      P[i] += v
      W[i] += v * prob
    }
    rows.set(p.id, { rem, nx: sum(vals(idx, p.id, year + 1, 'proj')), weighted: rem * prob })
  }
  return { pipe, rows, C, P, W, fyC: sum(C), fyP: sum(P), fyW: sum(W) }
}
export type PipelineOutlook = ReturnType<typeof pipelineOutlook>

const EMPTY_ROW: PipelineRow = { rem: 0, nx: 0, weighted: 0 }
export const rowOf = (o: PipelineOutlook, id: string) => o.rows.get(id) ?? EMPTY_ROW

/** Totals per stage for the open stages. */
export function stageTotals(o: PipelineOutlook) {
  return OPEN_STAGES.map(({ stage }) => {
    const list = o.pipe.filter((p) => stageOf(p) === stage)
    return {
      stage,
      count: list.length,
      rem: sum(list.map((p) => rowOf(o, p.id).rem)),
      weighted: sum(list.map((p) => rowOf(o, p.id).weighted)),
    }
  })
}

/** Pipeline per customer account, largest (this year + next year) first. */
export function byAccount(list: Project[], o: PipelineOutlook) {
  const g = new Map<string, { account: string; rem: number; nx: number; count: number }>()
  for (const p of list) {
    const account = accountOf(p)
    const r = rowOf(o, p.id)
    const a = g.get(account) ?? { account, rem: 0, nx: 0, count: 0 }
    a.rem += r.rem
    a.nx += r.nx
    a.count++
    g.set(account, a)
  }
  return [...g.values()].sort((a, b) => b.rem + b.nx - (a.rem + a.nx) || a.account.localeCompare(b.account))
}
