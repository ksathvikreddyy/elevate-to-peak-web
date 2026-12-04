import { useMemo, useRef, useState, type FormEvent } from 'react'
import { ChevronsUpDownIcon, ExternalLinkIcon, FileIcon, Trash2Icon, UploadIcon } from 'lucide-react'
import { toast } from 'sonner'

import { useConfirm } from '@/components/app/confirm-dialog'
import { Button } from '@/components/ui/button'
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel, FieldLegend, FieldSet } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from '@/components/ui/item'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Spinner } from '@/components/ui/spinner'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import {
  MAX_ATTACHMENT_BYTES,
  attachmentUrl,
  deleteAttachment,
  deleteExpense,
  saveExpense,
  uploadAttachment,
  type ExpenseValues,
} from '@/data/mutations'
import { useAttachments, useExpenses, useProjects } from '@/data/queries'
import { TODAY, fromMonthInput, num, toMonthInput } from '@/domain/format'
import type { Expense, ExpenseAttachment } from '@/domain/types'
import { cn } from '@/lib/utils'
import { expenseStatus } from '@/pages/expenses/expense-calc'
import { ExpenseStatusBadge } from '@/pages/expenses/expense-status-badge'

interface FormState {
  project_id: string
  description: string
  total: string
  expense_month: string
  amount_to_invoice: string
  planned_invoice_month: string
  invoiced: boolean
  invoiced_month: string
  cost_in_tableau: boolean
  revenue_in_tableau: boolean
  revenue_realized: boolean
  contacted_finance: boolean
  comments: string
  link: string
}
type Errors = Partial<Record<keyof FormState, string>>
type Flag = 'cost_in_tableau' | 'revenue_in_tableau' | 'revenue_realized' | 'contacted_finance'

const FLAGS: [Flag, string][] = [
  ['cost_in_tableau', 'Cost in Tableau'],
  ['revenue_in_tableau', 'Revenue in Tableau'],
  ['revenue_realized', 'India revenue realized'],
  ['contacted_finance', 'Contacted India Finance'],
]

const toForm = (e?: Expense): FormState => ({
  project_id: e?.project_id ?? '',
  description: e?.description ?? '',
  total: e ? String(e.total) : '',
  expense_month: toMonthInput(e?.expense_month),
  amount_to_invoice: e ? String(e.amount_to_invoice) : '',
  planned_invoice_month: toMonthInput(e?.planned_invoice_month),
  invoiced: e?.invoiced ?? false,
  invoiced_month: toMonthInput(e?.invoiced_month),
  cost_in_tableau: e?.cost_in_tableau ?? false,
  revenue_in_tableau: e?.revenue_in_tableau ?? false,
  revenue_realized: e?.revenue_realized ?? false,
  contacted_finance: e?.contacted_finance ?? false,
  comments: e?.comments ?? '',
  link: e?.link ?? '',
})

function validate(f: FormState): { errors: Errors; values?: ExpenseValues } {
  const errors: Errors = {}
  const total = num(f.total)
  const amount = num(f.amount_to_invoice)
  if (!f.project_id) errors.project_id = 'Choose the project.'
  if (!f.description.trim()) errors.description = 'Describe the expense.'
  if (total == null || !(total > 0)) errors.total = 'Enter an amount greater than 0.'
  if (f.amount_to_invoice.trim() && (amount == null || amount < 0)) errors.amount_to_invoice = 'Enter a valid amount, or leave it empty.'
  if (f.link.trim() && !URL.canParse(f.link.trim())) errors.link = 'Enter a full link, starting with https://'
  if (Object.keys(errors).length) return { errors }
  return {
    errors,
    values: {
      project_id: f.project_id,
      description: f.description.trim(),
      total: total!,
      expense_month: fromMonthInput(f.expense_month),
      amount_to_invoice: f.amount_to_invoice.trim() ? amount! : total!,
      planned_invoice_month: fromMonthInput(f.planned_invoice_month),
      invoiced: f.invoiced,
      invoiced_month: f.invoiced ? fromMonthInput(f.invoiced_month) : null,
      cost_in_tableau: f.cost_in_tableau,
      revenue_in_tableau: f.revenue_in_tableau,
      revenue_realized: f.revenue_realized,
      contacted_finance: f.contacted_finance,
      comments: f.comments.trim() || null,
      link: f.link.trim() || null,
    },
  }
}

const fileSize = (bytes: number | null) =>
  bytes == null ? '' : bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`
const errorMessage = (e: unknown) => (e instanceof Error ? e.message : String(e))

/** Add / edit a re-invoiced expense with its tracking flags and vendor invoices. expenseId null = new expense. */
export function ExpenseSheet({
  expenseId,
  open,
  onOpenChange,
}: {
  expenseId: string | null
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full data-[side=right]:sm:max-w-xl">
        {/* The content unmounts when the sheet closes, so each opening starts from fresh form state. */}
        <ExpenseSheetBody expenseId={expenseId} onClose={() => onOpenChange(false)} />
      </SheetContent>
    </Sheet>
  )
}

function ExpenseSheetBody({ expenseId, onClose }: { expenseId: string | null; onClose: () => void }) {
  const expenses = useExpenses()
  const existing = expenseId ? expenses.data?.find((e) => e.id === expenseId) : undefined

  if (expenseId && !existing) {
    return (
      <SheetHeader>
        <SheetTitle>Expense</SheetTitle>
        <SheetDescription>
          {expenses.isLoading ? <Spinner /> : 'This expense no longer exists. It may have been deleted by someone else.'}
        </SheetDescription>
      </SheetHeader>
    )
  }
  return <ExpenseForm initial={existing} onClose={onClose} />
}

function ExpenseForm({ initial, onClose }: { initial?: Expense; onClose: () => void }) {
  const projects = useProjects()
  const expenses = useExpenses()
  const { confirm, dialog } = useConfirm()
  const [id, setId] = useState<string | null>(initial?.id ?? null)
  const [f, setF] = useState<FormState>(() => toForm(initial))
  const [errors, setErrors] = useState<Errors>({})
  const [saving, setSaving] = useState(false)
  const [pickOpen, setPickOpen] = useState(false)

  const options = useMemo(
    () =>
      (projects.data ?? [])
        .map((p) => ({ project: p, label: `${p.customer_name} · ${p.name}` }))
        .sort((a, b) => a.label.localeCompare(b.label)),
    [projects.data],
  )
  const selected = options.find((o) => o.project.id === f.project_id)

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setF((cur) => ({ ...cur, [key]: value }))
    if (errors[key]) setErrors((cur) => ({ ...cur, [key]: undefined }))
  }
  const setInvoiced = (on: boolean) =>
    setF((cur) => ({ ...cur, invoiced: on, invoiced_month: on && !cur.invoiced_month ? TODAY().slice(0, 7) : cur.invoiced_month }))

  const status = expenseStatus({ ...f, planned_invoice_month: fromMonthInput(f.planned_invoice_month) })

  const submit = async (ev: FormEvent) => {
    ev.preventDefault()
    const { errors: errs, values } = validate(f)
    setErrors(errs)
    if (!values) return
    setSaving(true)
    try {
      const savedId = await saveExpense(id, values)
      if (id) {
        toast.success('Expense saved')
        onClose()
      } else {
        setId(savedId)
        setF((cur) => ({ ...cur, amount_to_invoice: String(values.amount_to_invoice) }))
        toast.success('Saved — you can now attach files')
      }
    } catch (e) {
      toast.error(errorMessage(e))
    } finally {
      setSaving(false)
    }
  }

  const remove = async () => {
    if (!id) return
    const files = expenses.data?.find((e) => e.id === id)?.attachment_count ?? 0
    const ok = await confirm({
      title: 'Delete this expense?',
      description: `The expense${files ? ` and its ${files} attached file${files === 1 ? '' : 's'}` : ''} will be deleted. This can’t be undone.`,
      confirmLabel: 'Delete expense',
      destructive: true,
    })
    if (!ok) return
    try {
      await deleteExpense(id)
      toast.success('Expense deleted')
      onClose()
    } catch (e) {
      toast.error(errorMessage(e))
    }
  }

  return (
    <>
      <SheetHeader>
        <SheetTitle>{id ? 'Expense' : 'Add expense'}</SheetTitle>
        <SheetDescription className="flex items-center gap-2">
          Status <ExpenseStatusBadge status={status} />
        </SheetDescription>
      </SheetHeader>

      <form id="expense-form" onSubmit={submit} noValidate className="flex-1 overflow-y-auto px-4">
        <FieldGroup>
          <Field data-invalid={!!errors.project_id}>
            <FieldLabel htmlFor="expense-project">Project *</FieldLabel>
            <Popover open={pickOpen} onOpenChange={setPickOpen}>
              <PopoverTrigger asChild>
                <Button
                  id="expense-project"
                  type="button"
                  variant="outline"
                  role="combobox"
                  aria-expanded={pickOpen}
                  aria-invalid={!!errors.project_id}
                  className="w-full justify-between font-normal"
                >
                  <span className={cn('truncate', !selected && 'text-muted-foreground')}>
                    {selected?.label ?? (projects.isLoading ? 'Loading projects…' : 'Select a project…')}
                  </span>
                  <ChevronsUpDownIcon data-icon="inline-end" className="text-muted-foreground" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-(--radix-popover-trigger-width) p-0" align="start">
                <Command>
                  <CommandInput placeholder="Search customer, project or PS ID…" />
                  <CommandList>
                    <CommandEmpty>No project found.</CommandEmpty>
                    <CommandGroup>
                      {options.map((o) => (
                        <CommandItem
                          key={o.project.id}
                          value={`${o.label} ${o.project.ps_id ?? ''} ${o.project.id}`}
                          data-checked={o.project.id === f.project_id}
                          onSelect={() => {
                            set('project_id', o.project.id)
                            setPickOpen(false)
                          }}
                        >
                          <span className="truncate">{o.label}</span>
                          {o.project.ps_id && <span className="ml-auto font-mono text-xs text-muted-foreground">{o.project.ps_id}</span>}
                        </CommandItem>
                      ))}
                    </CommandGroup>
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>
            {selected && !errors.project_id && (
              <FieldDescription>
                {[selected.project.ps_id && `PS ID ${selected.project.ps_id}`, selected.project.pm_name && `PM ${selected.project.pm_name}`, selected.project.sr_manager_name && `Sr. manager ${selected.project.sr_manager_name}`]
                  .filter(Boolean)
                  .join(' · ')}
              </FieldDescription>
            )}
            <FieldError>{errors.project_id}</FieldError>
          </Field>

          <Field data-invalid={!!errors.description}>
            <FieldLabel htmlFor="expense-description">Description *</FieldLabel>
            <Textarea
              id="expense-description"
              value={f.description}
              aria-invalid={!!errors.description}
              onChange={(e) => set('description', e.target.value)}
            />
            <FieldError>{errors.description}</FieldError>
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field data-invalid={!!errors.total}>
              <FieldLabel htmlFor="expense-total">Expense total (USD) *</FieldLabel>
              <Input
                id="expense-total"
                inputMode="decimal"
                value={f.total}
                aria-invalid={!!errors.total}
                onChange={(e) => set('total', e.target.value)}
              />
              <FieldError>{errors.total}</FieldError>
            </Field>
            <Field>
              <FieldLabel htmlFor="expense-month">Expense month</FieldLabel>
              <Input id="expense-month" type="month" value={f.expense_month} onChange={(e) => set('expense_month', e.target.value)} />
            </Field>
            <Field data-invalid={!!errors.amount_to_invoice}>
              <FieldLabel htmlFor="expense-amount">Amount to invoice (USD)</FieldLabel>
              <Input
                id="expense-amount"
                inputMode="decimal"
                placeholder="Same as expense total"
                value={f.amount_to_invoice}
                aria-invalid={!!errors.amount_to_invoice}
                onChange={(e) => set('amount_to_invoice', e.target.value)}
              />
              <FieldError>{errors.amount_to_invoice}</FieldError>
            </Field>
            <Field>
              <FieldLabel htmlFor="expense-planned">Planned invoicing month</FieldLabel>
              <Input
                id="expense-planned"
                type="month"
                value={f.planned_invoice_month}
                onChange={(e) => set('planned_invoice_month', e.target.value)}
              />
            </Field>
          </div>

          <FieldSet>
            <FieldLegend variant="label">Tracking</FieldLegend>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field orientation="horizontal">
                <Switch id="expense-invoiced" checked={f.invoiced} onCheckedChange={setInvoiced} />
                <FieldLabel htmlFor="expense-invoiced">Invoiced to client</FieldLabel>
              </Field>
              <Field>
                <FieldLabel htmlFor="expense-invoiced-month" className="sr-only">
                  Invoiced month
                </FieldLabel>
                <Input
                  id="expense-invoiced-month"
                  type="month"
                  disabled={!f.invoiced}
                  value={f.invoiced ? f.invoiced_month : ''}
                  onChange={(e) => set('invoiced_month', e.target.value)}
                />
              </Field>
              {FLAGS.map(([key, label]) => (
                <Field key={key} orientation="horizontal">
                  <Switch id={`expense-${key}`} checked={f[key]} onCheckedChange={(on) => set(key, on)} />
                  <FieldLabel htmlFor={`expense-${key}`}>{label}</FieldLabel>
                </Field>
              ))}
            </div>
          </FieldSet>

          <Field>
            <FieldLabel htmlFor="expense-comments">Comments</FieldLabel>
            <Textarea id="expense-comments" value={f.comments} onChange={(e) => set('comments', e.target.value)} />
          </Field>

          <Field data-invalid={!!errors.link}>
            <FieldLabel htmlFor="expense-link">Folder link</FieldLabel>
            <Input
              id="expense-link"
              type="url"
              placeholder="https://"
              value={f.link}
              aria-invalid={!!errors.link}
              onChange={(e) => set('link', e.target.value)}
            />
            <FieldError>{errors.link}</FieldError>
          </Field>

          <Attachments expenseId={id} confirm={confirm} />
        </FieldGroup>
      </form>

      <SheetFooter className="flex-row items-center border-t">
        {id && (
          <Button type="button" variant="destructive" onClick={() => void remove()} disabled={saving}>
            <Trash2Icon data-icon="inline-start" />
            Delete
          </Button>
        )}
        <div className="ml-auto flex gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            {id && !initial ? 'Close' : 'Cancel'}
          </Button>
          <Button type="submit" form="expense-form" disabled={saving}>
            {saving && <Spinner data-icon="inline-start" />}
            Save expense
          </Button>
        </div>
      </SheetFooter>
      {dialog}
    </>
  )
}

function Attachments({
  expenseId,
  confirm,
}: {
  expenseId: string | null
  confirm: ReturnType<typeof useConfirm>['confirm']
}) {
  const attachments = useAttachments(expenseId)
  const input = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)

  const upload = async (files: File[]) => {
    if (!expenseId || !files.length) return
    setUploading(true)
    let done = 0
    for (const file of files) {
      if (file.size > MAX_ATTACHMENT_BYTES) {
        toast.error(`${file.name} is larger than 20 MB.`)
        continue
      }
      try {
        await uploadAttachment(expenseId, file)
        done++
      } catch (e) {
        toast.error(errorMessage(e))
      }
    }
    setUploading(false)
    if (done) toast.success(`${done} file${done === 1 ? '' : 's'} attached`)
  }

  const openFile = async (a: ExpenseAttachment) => {
    // Open the tab before the await so pop-up blockers allow it.
    const tab = window.open('about:blank', '_blank')
    try {
      const url = await attachmentUrl(a.storage_path)
      if (tab) {
        tab.opener = null
        tab.location.href = url
      } else window.location.assign(url)
    } catch (e) {
      tab?.close()
      toast.error(errorMessage(e))
    }
  }

  const removeFile = async (a: ExpenseAttachment) => {
    const ok = await confirm({
      title: 'Remove this file?',
      description: `${a.file_name} will be deleted. This can’t be undone.`,
      confirmLabel: 'Remove',
      destructive: true,
    })
    if (!ok) return
    try {
      await deleteAttachment(a)
      toast.success('File removed')
    } catch (e) {
      toast.error(errorMessage(e))
    }
  }

  return (
    <FieldSet>
      <FieldLegend variant="label">Vendor invoices</FieldLegend>
      {!expenseId ? (
        <FieldDescription>Save the expense first, then attach vendor invoices (up to 20 MB each).</FieldDescription>
      ) : (
        <>
          {attachments.isLoading ? (
            <Spinner />
          ) : attachments.error ? (
            <FieldError>{errorMessage(attachments.error)}</FieldError>
          ) : attachments.data?.length ? (
            <ItemGroup className="gap-2">
              {attachments.data.map((a) => (
                <Item key={a.id} variant="outline" size="sm">
                  <ItemMedia>
                    <FileIcon className="size-4 text-muted-foreground" />
                  </ItemMedia>
                  <ItemContent className="min-w-0">
                    <ItemTitle className="truncate">{a.file_name}</ItemTitle>
                    <ItemDescription>{fileSize(a.size_bytes)}</ItemDescription>
                  </ItemContent>
                  <ItemActions>
                    <Button type="button" variant="outline" size="sm" onClick={() => void openFile(a)}>
                      <ExternalLinkIcon data-icon="inline-start" />
                      Open
                    </Button>
                    <Button type="button" variant="ghost" size="sm" onClick={() => void removeFile(a)}>
                      Remove
                    </Button>
                  </ItemActions>
                </Item>
              ))}
            </ItemGroup>
          ) : (
            <FieldDescription>No files attached yet.</FieldDescription>
          )}
          <input
            ref={input}
            type="file"
            multiple
            className="hidden"
            onChange={(e) => {
              const files = Array.from(e.target.files ?? [])
              e.target.value = ''
              void upload(files)
            }}
          />
          <div>
            <Button type="button" variant="outline" onClick={() => input.current?.click()} disabled={uploading}>
              {uploading ? <Spinner data-icon="inline-start" /> : <UploadIcon data-icon="inline-start" />}
              {uploading ? 'Uploading…' : 'Attach files'}
            </Button>
          </div>
        </>
      )}
    </FieldSet>
  )
}

