import type { Database } from '@/lib/database.types'

type Tables = Database['public']['Tables']
type Views = Database['public']['Views']
type Enums = Database['public']['Enums']

export type Project = Views['v_projects']['Row']
export type ProjectRow = Tables['projects']['Row']
export type ProjectInsert = Tables['projects']['Insert']
export type ProjectRole = Tables['project_roles']['Row']
export type RevenueMonth = Tables['revenue_months']['Row']
export type FiscalMonth = Tables['fiscal_months']['Row']
export type RevenueTarget = Tables['revenue_targets']['Row']
export type Customer = Tables['customers']['Row']
export type Profile = Tables['profiles']['Row']
export type Expense = Views['v_expenses']['Row']
export type ExpenseRow = Tables['expenses']['Row']
export type ExpenseInsert = Tables['expenses']['Insert']
export type ExpenseAttachment = Tables['expense_attachments']['Row']

export type ProjectStatus = Enums['project_status']
export type PipelineStage = Enums['pipeline_stage']
export type ProjectType = Enums['project_type']
export type AppRole = Enums['app_role']

export const PROJECT_STATUSES: ProjectStatus[] = ['Pipeline', 'Confirmed', 'On hold', 'Closed']
export const PROJECT_TYPES: ProjectType[] = ['T&M', 'Fixed fee']
export const DELIVERY_MODELS = ['India', 'Hybrid'] as const
export const APP_ROLES: AppRole[] = ['viewer', 'manager', 'finance', 'admin']

/** Pipeline stages with their default win probability (APP-CONTEXT §4.4). */
export const STAGES: { stage: PipelineStage; prob: number }[] = [
  { stage: 'Proposing', prob: 25 },
  { stage: 'Solutioning', prob: 50 },
  { stage: 'Negotiating', prob: 75 },
  { stage: 'Won', prob: 100 },
  { stage: 'Wash', prob: 0 },
]
export const OPEN_STAGES = STAGES.slice(0, 3)
export const defaultProb = (stage: PipelineStage | null | undefined) => STAGES.find((s) => s.stage === stage)?.prob ?? 50

/** Expense status derived by v_expenses (APP-CONTEXT §4.6). */
export const EXPENSE_STATUSES = [
  { key: 'todo', label: 'To invoice' },
  { key: 'overdue', label: 'Overdue' },
  { key: 'invoiced', label: 'Invoiced' },
  { key: 'tableau', label: 'In Tableau' },
  { key: 'realized', label: 'Realized' },
] as const
export type ExpenseStatus = (typeof EXPENSE_STATUSES)[number]['key']
export const expenseStatusLabel = (s: string | null | undefined) => EXPENSE_STATUSES.find((x) => x.key === s)?.label ?? '–'
