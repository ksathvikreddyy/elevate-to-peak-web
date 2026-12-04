import { createClient } from '@/lib/client'
import { queryClient } from '@/lib/query-client'
import type { RoleInput } from '@/domain/projections'
import type { AppRole, ExpenseInsert, FiscalMonth, ProjectInsert } from '@/domain/types'
import { qk } from './queries'

/**
 * Writes to Supabase. Every function throws an Error with a user-friendly message on failure and refreshes
 * the affected queries on success (Realtime refreshes other users' screens).
 */
const sb = () => createClient()

interface PgError {
  message: string
  code?: string
  details?: string | null
}
function friendly(e: PgError): Error {
  if (e.code === '23505') {
    const field = /\((\w+)\)/.exec(e.details ?? '')?.[1]?.replace(/_/g, ' ')
    return new Error(field ? `Another record already uses this ${field}.` : 'This value already exists.')
  }
  if (e.code === '23503') return new Error('It is still used elsewhere, so it cannot be removed.')
  if (e.code === '23514') return new Error('A value is outside the allowed range. Check the form.')
  if (e.code === '42501') return new Error('You are not signed in, or your session expired. Sign in again.')
  return new Error(e.message)
}
function check<T>(r: { data: T; error: PgError | null }): T {
  if (r.error) throw friendly(r.error)
  return r.data
}
/** Like check(), for writes that return the saved row. */
function one<T>(r: { data: T | null; error: PgError | null }): T {
  const row = check(r)
  if (row == null) throw new Error('Nothing was saved. The record may have been deleted by someone else.')
  return row
}
const refresh = (...keys: (readonly unknown[])[]) => Promise.all(keys.map((queryKey) => queryClient.invalidateQueries({ queryKey })))

// ---------- projects ----------

export type ProjectValues = Omit<ProjectInsert, 'id' | 'created_at' | 'created_by' | 'updated_at' | 'updated_by'>

/** Insert (id null) or update a project. Returns its id. */
export async function saveProject(id: string | null, values: ProjectValues): Promise<string> {
  const q = id
    ? sb().from('projects').update(values).eq('id', id).select('id').single()
    : sb().from('projects').insert(values).select('id').single()
  const row = one(await q)
  await refresh(qk.projects, qk.expenses)
  return row.id
}

/** Partial update, e.g. a pipeline stage change. The database applies the Won / Wash rules. */
export async function updateProject(id: string, patch: Partial<ProjectValues>) {
  check(await sb().from('projects').update(patch).eq('id', id))
  await refresh(qk.projects, qk.expenses)
}

/** Deletes a project with its roles, revenue months and comments. Fails while expenses reference it. */
export async function deleteProject(id: string) {
  const { count } = await sb().from('expenses').select('id', { count: 'exact', head: true }).eq('project_id', id)
  if (count) throw new Error(`This project has ${count} expense${count === 1 ? '' : 's'}. Delete or move them first, or set the status to Closed.`)
  check(await sb().from('projects').delete().eq('id', id))
  await refresh(qk.projects, qk.revenue, qk.roles)
}

/** Replace all pricing roles of a project in one transaction. */
export async function replaceProjectRoles(projectId: string, roles: RoleInput[]) {
  check(await sb().rpc('replace_project_roles', { p_project_id: projectId, p_roles: roles as never }))
  await refresh(qk.roles, qk.projects)
}

// ---------- revenue ----------

export interface ProjectionInput {
  month: string
  projected: number | null
  projected_override: number | null
}
/** Atomic save of projections for one project. Both values are written per month; months with an actual are skipped. */
export async function saveProjections(projectId: string, months: ProjectionInput[]) {
  if (!months.length) return 0
  const n = check(await sb().rpc('save_projections', { p_project_id: projectId, p_months: months as never }))
  await refresh(qk.revenue)
  return n
}

export interface ActualInput {
  project_id: string
  month: string
  actual: number | null
  gp_pct: number | null
}
/** Atomic save of actuals and GP% (fraction). Both values are written per row, so pass the current value for the one you keep. */
export async function saveActuals(rows: ActualInput[]) {
  if (!rows.length) return 0
  const n = check(await sb().rpc('save_actuals', { p_rows: rows as never }))
  await refresh(qk.revenue)
  return n
}

// ---------- billing calendar, month close, targets ----------

/** Close (Finance: actuals are final) or reopen a fiscal month. closed_by is set by the database. */
export async function setMonthClosed(month: string, closed: boolean) {
  check(await sb().from('fiscal_months').upsert({ month, closed_at: closed ? new Date().toISOString() : null }, { onConflict: 'month' }))
  await refresh(qk.fiscal)
}

/** Save Finance period dates / deadlines for a month. Null dates fall back to the last-Saturday rule. */
export async function saveFiscalMonth(row: Pick<FiscalMonth, 'month'> & Partial<Omit<FiscalMonth, 'closed_by'>>) {
  check(await sb().from('fiscal_months').upsert(row, { onConflict: 'month' }))
  await refresh(qk.fiscal)
}

export async function saveTarget(year: number, amount: number) {
  check(await sb().from('revenue_targets').upsert({ year, amount }, { onConflict: 'year' }))
  await refresh(qk.targets)
}
export async function deleteTarget(year: number) {
  check(await sb().from('revenue_targets').delete().eq('year', year))
  await refresh(qk.targets)
}

// ---------- customers & people ----------

export async function saveCustomer(id: string | null, values: { name: string; account: string | null }): Promise<string> {
  const q = id
    ? sb().from('customers').update(values).eq('id', id).select('id').single()
    : sb().from('customers').insert(values).select('id').single()
  const row = one(await q)
  await refresh(qk.customers, qk.projects, qk.expenses)
  return row.id
}
export async function deleteCustomer(id: string) {
  check(await sb().from('customers').delete().eq('id', id))
  await refresh(qk.customers)
}

export interface ProfileValues {
  name: string
  email: string | null
  role?: AppRole
  active?: boolean
}
/** Insert or update a person. Emails are stored lower-case; sign-up links an account by email. */
export async function saveProfile(id: string | null, values: ProfileValues): Promise<string> {
  const v = { ...values, name: values.name.trim(), email: values.email?.trim().toLowerCase() || null }
  const q = id
    ? sb().from('profiles').update(v).eq('id', id).select('id').single()
    : sb().from('profiles').insert(v).select('id').single()
  const row = one(await q)
  await refresh(qk.profiles, qk.projects, qk.expenses)
  return row.id
}
/** Removing a person clears them as PM / Sr. manager on their projects. */
export async function deleteProfile(id: string) {
  check(await sb().from('profiles').delete().eq('id', id))
  await refresh(qk.profiles, qk.projects, qk.expenses)
}

// ---------- expenses ----------

export type ExpenseValues = Omit<ExpenseInsert, 'id' | 'created_at' | 'created_by' | 'updated_at' | 'updated_by'>

export async function saveExpense(id: string | null, values: ExpenseValues): Promise<string> {
  const q = id
    ? sb().from('expenses').update(values).eq('id', id).select('id').single()
    : sb().from('expenses').insert(values).select('id').single()
  const row = one(await q)
  await refresh(qk.expenses)
  return row.id
}
export async function updateExpense(id: string, patch: Partial<ExpenseValues>) {
  check(await sb().from('expenses').update(patch).eq('id', id))
  await refresh(qk.expenses)
}
/** Deletes the expense, its attachment rows (cascade) and the files in Storage. */
export async function deleteExpense(id: string) {
  const files = check(await sb().from('expense_attachments').select('storage_path').eq('expense_id', id)) ?? []
  if (files.length) await sb().storage.from(BUCKET).remove(files.map((f) => f.storage_path))
  check(await sb().from('expenses').delete().eq('id', id))
  await refresh(qk.expenses)
}

// ---------- attachments (Storage bucket expense-attachments, max 20 MB) ----------

export const BUCKET = 'expense-attachments'
export const MAX_ATTACHMENT_BYTES = 20 * 1024 * 1024

export async function uploadAttachment(expenseId: string, file: File) {
  if (file.size > MAX_ATTACHMENT_BYTES) throw new Error(`${file.name} is larger than 20 MB.`)
  // crypto.randomUUID() needs HTTPS; getRandomValues also works on the plain-HTTP server address.
  const unique = Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join('')
  const path = `${expenseId}/${unique}-${file.name.replace(/[^\w.\- ]+/g, '_')}`
  const up = await sb().storage.from(BUCKET).upload(path, file, { contentType: file.type || undefined })
  if (up.error) throw new Error(up.error.message)
  const res = await sb()
    .from('expense_attachments')
    .insert({ expense_id: expenseId, storage_path: path, file_name: file.name, size_bytes: file.size, content_type: file.type || null })
  if (res.error) {
    await sb().storage.from(BUCKET).remove([path])
    throw friendly(res.error)
  }
  await refresh(qk.attachments(expenseId), qk.expenses)
}

export async function deleteAttachment(att: { id: string; expense_id: string; storage_path: string }) {
  await sb().storage.from(BUCKET).remove([att.storage_path])
  check(await sb().from('expense_attachments').delete().eq('id', att.id))
  await refresh(qk.attachments(att.expense_id), qk.expenses)
}

/** Short-lived link to open or download an attachment. */
export async function attachmentUrl(storagePath: string) {
  const { data, error } = await sb().storage.from(BUCKET).createSignedUrl(storagePath, 120)
  if (error) throw new Error(error.message)
  return data.signedUrl
}
