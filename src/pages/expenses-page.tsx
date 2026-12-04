import { useMemo, useState } from 'react'
import { CheckIcon, DownloadIcon, PaperclipIcon, PlusIcon, WalletIcon } from 'lucide-react'
import { toast } from 'sonner'

import { FilterSelect } from '@/components/app/filter-select'
import { KpiCard, KpiGrid } from '@/components/app/kpi-card'
import { PageHeader } from '@/components/app/page-header'
import { PageError, PageLoading } from '@/components/app/page-state'
import { SearchInput } from '@/components/app/search-input'
import { Button } from '@/components/ui/button'
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Toggle } from '@/components/ui/toggle'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { updateExpense } from '@/data/mutations'
import { useExpenses } from '@/data/queries'
import { TODAY, full, includesText, money, monthLabel, uniqueSorted } from '@/domain/format'
import { expenseStatusLabel, type Expense } from '@/domain/types'
import { downloadBook, stamp } from '@/lib/xlsx'
import { ExpenseSheet } from '@/pages/expense-sheet'
import { expenseSummary } from '@/pages/expenses/expense-calc'
import { ExpenseStatusBadge } from '@/pages/expenses/expense-status-badge'

const TRACKING = [
  { key: 'invoiced', label: 'Invoiced', title: 'Invoiced to client' },
  { key: 'cost_in_tableau', label: 'Cost', title: 'Cost in Tableau' },
  { key: 'revenue_in_tableau', label: 'Revenue', title: 'Revenue in Tableau' },
  { key: 'revenue_realized', label: 'Realized', title: 'India revenue realized' },
  { key: 'contacted_finance', label: 'Finance', title: 'Contacted India Finance' },
] as const
type TrackingKey = (typeof TRACKING)[number]['key']

const yn = (v: boolean) => (v ? 'Yes' : 'No')

/** Project expenses re-invoiced to clients, with invoicing / Tableau / realization tracking (APP-CONTEXT §4.6). */
export function ExpensesPage() {
  const expenses = useExpenses()
  const [q, setQ] = useState('')
  const [customer, setCustomer] = useState('')
  const [status, setStatus] = useState('')
  const [pending, setPending] = useState<Set<string>>(() => new Set())
  // The id is kept while the sheet closes so its content doesn't change during the animation.
  const [sheet, setSheet] = useState<{ id: string | null; open: boolean }>({ id: null, open: false })

  const all = useMemo(() => expenses.data ?? [], [expenses.data])
  const s = useMemo(() => expenseSummary(all), [all])
  const customers = useMemo(() => uniqueSorted(all.map((e) => e.customer_name)), [all])
  const rows = useMemo(
    () =>
      all
        .filter(
          (e) =>
            (!customer || e.customer_name === customer) &&
            (!status || e.status === status) &&
            includesText(q, e.description, e.project_name, e.ps_id, e.comments),
        )
        .sort((a, b) => (b.expense_month ?? '').localeCompare(a.expense_month ?? '')),
    [all, customer, status, q],
  )

  if (expenses.isLoading) return <PageLoading />
  if (expenses.error) return <PageError error={expenses.error} />

  const open = (id: string | null) => setSheet({ id, open: true })

  const track = async (e: Expense, key: TrackingKey, on: boolean) => {
    const k = `${e.id}:${key}`
    setPending((cur) => new Set(cur).add(k))
    try {
      const patch: Partial<Record<TrackingKey, boolean>> & { invoiced_month?: string } = { [key]: on }
      if (key === 'invoiced' && on && !e.invoiced_month) patch.invoiced_month = `${TODAY().slice(0, 7)}-01`
      await updateExpense(e.id, patch)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err))
    } finally {
      setPending((cur) => {
        const next = new Set(cur)
        next.delete(k)
        return next
      })
    }
  }

  const download = () =>
    downloadBook(`elevate-to-peak-expenses-${stamp()}.xlsx`, [
      [
        'Expenses',
        [
          [
            'Project PSID',
            'Project Name',
            'Customer',
            'Expense Description',
            'Expense total $',
            'Expense Month',
            'Planned Month for Client Invoicing',
            'Amount to be invoiced $',
            'Invoiced to client?',
            'Invoiced Month',
            'Cost in Tableau',
            'Revenue in Tableau?',
            'India Revenue realized?',
            'Contacted India Finance?',
            'Status',
            'Comments',
            'Link',
          ],
          ...rows.map((e) => [
            e.ps_id ?? '',
            e.project_name,
            e.customer_name,
            e.description,
            e.total,
            monthLabel(e.expense_month),
            monthLabel(e.planned_invoice_month),
            e.amount_to_invoice,
            yn(e.invoiced),
            monthLabel(e.invoiced_month),
            yn(e.cost_in_tableau),
            yn(e.revenue_in_tableau),
            yn(e.revenue_realized),
            yn(e.contacted_finance),
            expenseStatusLabel(e.status),
            e.comments ?? '',
            e.link ?? '',
          ]),
        ],
      ],
    ])

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Expenses"
        description="Project expenses re-invoiced to clients: invoicing, Tableau and revenue realization status, comments and vendor invoices."
        actions={
          <>
            <Button variant="outline" onClick={download} disabled={!rows.length}>
              <DownloadIcon data-icon="inline-start" />
              Download
            </Button>
            <Button onClick={() => open(null)}>
              <PlusIcon data-icon="inline-start" />
              Add expense
            </Button>
          </>
        }
      />

      <KpiGrid className="xl:grid-cols-4">
        <KpiCard highlight label="Expenses" value={money(s.total)} sub={`${s.count} item${s.count === 1 ? '' : 's'}`} />
        <KpiCard label="To invoice to clients" value={money(s.toInvoice)} />
        <KpiCard label="Pending invoicing" value={money(s.pending)} sub={`${s.overdue} overdue`} tone="negative" />
        <KpiCard label="India revenue realized" value={money(s.realized)} />
      </KpiGrid>

      <KpiGrid>
        {s.byStatus.map((b) => (
          <KpiCard
            key={b.key}
            label={b.label}
            value={money(b.amount)}
            sub={`${b.count} item${b.count === 1 ? '' : 's'}`}
            tone={b.key === 'overdue' && b.count ? 'negative' : undefined}
            active={status === b.key}
            onClick={() => setStatus((cur) => (cur === b.key ? '' : b.key))}
          />
        ))}
      </KpiGrid>

      <div className="flex flex-wrap items-center gap-2">
        <SearchInput value={q} onChange={setQ} placeholder="Search description, project, PS ID, comments" />
        <FilterSelect value={customer} onChange={setCustomer} allLabel="All customers" label="Customer" options={customers} className="w-56" />
      </div>

      {rows.length ? (
        <div className="rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Project</TableHead>
                <TableHead>Description</TableHead>
                <TableHead>Expense month</TableHead>
                <TableHead className="text-right">Expense $</TableHead>
                <TableHead className="text-right">To invoice $</TableHead>
                <TableHead>Planned invoicing</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Tracking</TableHead>
                <TableHead>Comments</TableHead>
                <TableHead>
                  <PaperclipIcon className="size-4" aria-label="Attachments" />
                </TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((e) => (
                <TableRow key={e.id}>
                  <TableCell>
                    <div className="font-medium">{e.project_name}</div>
                    <div className="text-xs text-muted-foreground">{[e.ps_id, e.customer_name].filter(Boolean).join(' · ')}</div>
                  </TableCell>
                  <TableCell className="min-w-56 whitespace-normal">{e.description}</TableCell>
                  <TableCell>{monthLabel(e.expense_month) || '–'}</TableCell>
                  <TableCell className="text-right tabular-nums">{full(e.total)}</TableCell>
                  <TableCell className="text-right font-medium tabular-nums">{full(e.amount_to_invoice)}</TableCell>
                  <TableCell>{monthLabel(e.planned_invoice_month) || '–'}</TableCell>
                  <TableCell>
                    <ExpenseStatusBadge status={e.status} />
                  </TableCell>
                  <TableCell>
                    <div className="flex gap-1">
                      {TRACKING.map((t) => (
                        <Tooltip key={t.key}>
                          <TooltipTrigger asChild>
                            <Toggle
                              size="sm"
                              variant="outline"
                              pressed={e[t.key]}
                              disabled={pending.has(`${e.id}:${t.key}`)}
                              onPressedChange={(on) => void track(e, t.key, on)}
                              aria-label={t.title}
                            >
                              {e[t.key] && <CheckIcon data-icon="inline-start" />}
                              {t.label}
                            </Toggle>
                          </TooltipTrigger>
                          <TooltipContent>{t.title}</TooltipContent>
                        </Tooltip>
                      ))}
                    </div>
                  </TableCell>
                  <TableCell>
                    {e.comments ? (
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <span className="block max-w-48 truncate text-muted-foreground">{e.comments}</span>
                        </TooltipTrigger>
                        <TooltipContent className="whitespace-pre-wrap">{e.comments}</TooltipContent>
                      </Tooltip>
                    ) : (
                      <span className="text-muted-foreground">–</span>
                    )}
                  </TableCell>
                  <TableCell className="tabular-nums text-muted-foreground">{e.attachment_count || ''}</TableCell>
                  <TableCell className="text-right">
                    <Button variant="outline" size="sm" onClick={() => open(e.id)}>
                      Open
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <WalletIcon />
            </EmptyMedia>
            <EmptyTitle>{all.length ? 'No expenses match the filters' : 'No expenses yet'}</EmptyTitle>
            <EmptyDescription>
              {all.length
                ? 'Clear the search, customer or status filter.'
                : 'Add project expenses that are re-invoiced to clients to track their invoicing and realization.'}
            </EmptyDescription>
          </EmptyHeader>
          {!all.length && (
            <EmptyContent>
              <Button onClick={() => open(null)}>
                <PlusIcon data-icon="inline-start" />
                Add expense
              </Button>
            </EmptyContent>
          )}
        </Empty>
      )}

      <ExpenseSheet
        expenseId={sheet.id}
        open={sheet.open}
        onOpenChange={(o) => setSheet((cur) => ({ ...cur, open: o }))}
      />
    </div>
  )
}
