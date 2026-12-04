import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'

import { createClient } from '@/lib/client'
import { indexFiscal, type FiscalIndex } from '@/domain/calendar'
import { indexRevenue, type RevenueIndex } from '@/domain/revenue'
import type {
  Customer,
  Expense,
  ExpenseAttachment,
  FiscalMonth,
  Profile,
  Project,
  ProjectRole,
  RevenueMonth,
  RevenueTarget,
} from '@/domain/types'

/** Query keys. data/realtime.ts invalidates them when the matching tables change. */
export const qk = {
  projects: ['projects'] as const,
  revenue: ['revenue'] as const,
  fiscal: ['fiscal'] as const,
  targets: ['targets'] as const,
  customers: ['customers'] as const,
  profiles: ['profiles'] as const,
  roles: ['roles'] as const,
  expenses: ['expenses'] as const,
  attachments: (expenseId: string) => ['attachments', expenseId] as const,
}

const PAGE = 1000 // PostgREST returns at most 1000 rows per request

/** Read every row, page by page. */
async function fetchAll<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>) {
  const out: T[] = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1)
    if (error) throw new Error(error.message)
    out.push(...(data ?? []))
    if (!data || data.length < PAGE) return out
  }
}

const sb = () => createClient()

/** All projects and pipeline opportunities, with customer / PM / Sr. manager names (view v_projects). */
export function useProjects() {
  return useQuery({
    queryKey: qk.projects,
    queryFn: () => fetchAll<Project>((a, b) => sb().from('v_projects').select('*').order('name').range(a, b)),
  })
}

/** Every revenue month row plus an index projectId -> month -> row. */
export function useRevenue() {
  return useQuery({
    queryKey: qk.revenue,
    queryFn: () =>
      fetchAll<RevenueMonth>((a, b) => sb().from('revenue_months').select('*').order('project_id').order('month').range(a, b)),
    select: (rows): { rows: RevenueMonth[]; idx: RevenueIndex } => ({ rows, idx: indexRevenue(rows) }),
  })
}

/** Billing calendar and month-close rows plus an index by month. */
export function useFiscal() {
  return useQuery({
    queryKey: qk.fiscal,
    queryFn: () => fetchAll<FiscalMonth>((a, b) => sb().from('fiscal_months').select('*').order('month').range(a, b)),
    select: (rows): { rows: FiscalMonth[]; fi: FiscalIndex } => ({ rows, fi: indexFiscal(rows) }),
  })
}

export function useTargets() {
  return useQuery({
    queryKey: qk.targets,
    queryFn: () => fetchAll<RevenueTarget>((a, b) => sb().from('revenue_targets').select('*').order('year').range(a, b)),
  })
}

export function useCustomers() {
  return useQuery({
    queryKey: qk.customers,
    queryFn: () => fetchAll<Customer>((a, b) => sb().from('customers').select('*').order('name').range(a, b)),
  })
}

export function useProfiles() {
  return useQuery({
    queryKey: qk.profiles,
    queryFn: () => fetchAll<Profile>((a, b) => sb().from('profiles').select('*').order('name').range(a, b)),
  })
}

/** Pricing roles of every project, grouped by project id and ordered by sort_order. */
export function useRoles() {
  return useQuery({
    queryKey: qk.roles,
    queryFn: () =>
      fetchAll<ProjectRole>((a, b) => sb().from('project_roles').select('*').order('project_id').order('sort_order').range(a, b)),
    select: (rows) => {
      const byProject = new Map<string, ProjectRole[]>()
      for (const r of rows) byProject.set(r.project_id, [...(byProject.get(r.project_id) ?? []), r])
      return byProject
    },
  })
}

/** Expenses with project details and derived status (view v_expenses). */
export function useExpenses() {
  return useQuery({
    queryKey: qk.expenses,
    queryFn: () =>
      fetchAll<Expense>((a, b) =>
        sb().from('v_expenses').select('*').order('expense_month', { ascending: false, nullsFirst: false }).range(a, b),
      ),
  })
}

export function useAttachments(expenseId: string | null | undefined) {
  return useQuery({
    queryKey: qk.attachments(expenseId ?? ''),
    enabled: !!expenseId,
    queryFn: async () => {
      const { data, error } = await sb().from('expense_attachments').select('*').eq('expense_id', expenseId!).order('created_at')
      if (error) throw new Error(error.message)
      return data as ExpenseAttachment[]
    },
  })
}

/**
 * The data most revenue pages need: projects, revenue (with index), billing calendar and targets.
 * `isLoading` is true until all four have loaded; `error` is the first failure.
 */
export function useAppData() {
  const projects = useProjects()
  const revenue = useRevenue()
  const fiscal = useFiscal()
  const targets = useTargets()
  const all = [projects, revenue, fiscal, targets]
  return useMemo(
    () => ({
      isLoading: all.some((q) => q.isLoading),
      error: all.find((q) => q.error)?.error ?? null,
      projects: projects.data ?? [],
      revenueRows: revenue.data?.rows ?? [],
      idx: revenue.data?.idx ?? (new Map() as RevenueIndex),
      fiscalRows: fiscal.data?.rows ?? [],
      fi: fiscal.data?.fi ?? (new Map() as FiscalIndex),
      targets: targets.data ?? [],
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [projects.data, revenue.data, fiscal.data, targets.data, projects.isLoading, revenue.isLoading, fiscal.isLoading, targets.isLoading, projects.error, revenue.error, fiscal.error, targets.error],
  )
}
export type AppData = ReturnType<typeof useAppData>
