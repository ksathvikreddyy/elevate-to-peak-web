import { useMemo, useState } from 'react'
import { DownloadIcon, PencilIcon, PlusIcon, Trash2Icon } from 'lucide-react'
import { toast } from 'sonner'

import { useConfirm } from '@/components/app/confirm-dialog'
import { KpiCard, KpiGrid } from '@/components/app/kpi-card'
import { PageHeader } from '@/components/app/page-header'
import { PageError, PageLoading } from '@/components/app/page-state'
import { SearchInput } from '@/components/app/search-input'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { deleteCustomer } from '@/data/mutations'
import { useCustomers, useProjects } from '@/data/queries'
import { includesText, uniqueSorted } from '@/domain/format'
import type { Customer } from '@/domain/types'
import { downloadBook, stamp } from '@/lib/xlsx'
import { accountGroup, projectsByCustomer } from '@/pages/admin/admin'
import { CustomerDialog } from '@/pages/admin/customer-dialog'

export function CustomersPage() {
  const customers = useCustomers()
  const projects = useProjects()
  const [q, setQ] = useState('')
  const [dialog, setDialog] = useState<{ open: boolean; customer: Customer | null }>({ open: false, customer: null })
  const { confirm, dialog: confirmDialog } = useConfirm()

  const list = useMemo(() => customers.data ?? [], [customers.data])
  const use = useMemo(() => projectsByCustomer(projects.data ?? []), [projects.data])
  const groups = useMemo(() => uniqueSorted(list.map(accountGroup)), [list])

  if (customers.isLoading || projects.isLoading) return <PageLoading />
  if (customers.error || projects.error) return <PageError error={customers.error ?? projects.error} />

  const usage = (c: Customer) => use.get(c.id) ?? { total: 0, active: 0 }
  const rows = list.filter((c) => includesText(q, c.name, c.account))

  async function remove(c: Customer) {
    const ok = await confirm({
      title: `Delete ${c.name}?`,
      description: 'The customer is removed from the list. This cannot be undone.',
      confirmLabel: 'Delete',
      destructive: true,
    })
    if (!ok) return
    try {
      await deleteCustomer(c.id)
      toast.success(`${c.name} deleted.`)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e))
    }
  }

  function download() {
    downloadBook(`customers-${stamp()}.xlsx`, [
      [
        'Customers',
        [['Customer', 'Account group', 'Projects', 'Active projects'], ...list.map((c) => [c.name, accountGroup(c), usage(c).total, usage(c).active])],
      ],
    ])
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Customers"
        description="Customers and the account groups used in reports."
        actions={
          <>
            <Button variant="outline" onClick={download}>
              <DownloadIcon data-icon="inline-start" />
              Download Excel
            </Button>
            <Button onClick={() => setDialog({ open: true, customer: null })}>
              <PlusIcon data-icon="inline-start" />
              Add customer
            </Button>
          </>
        }
      />
      <KpiGrid className="lg:grid-cols-3 xl:grid-cols-3">
        <KpiCard label="Customers" value={list.length} />
        <KpiCard label="Account groups" value={groups.length} sub="Customers grouped for reports" />
        <KpiCard label="Customers without projects" value={list.filter((c) => !usage(c).total).length} sub="Can be deleted" />
      </KpiGrid>
      <SearchInput value={q} onChange={setQ} placeholder="Search customers or account groups" />
      <div className="rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Customer</TableHead>
              <TableHead>Account group</TableHead>
              <TableHead className="text-right">Projects</TableHead>
              <TableHead className="text-right">Active projects</TableHead>
              <TableHead className="w-24">
                <span className="sr-only">Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((c) => {
              const u = usage(c)
              return (
                <TableRow key={c.id}>
                  <TableCell className="font-medium">{c.name}</TableCell>
                  <TableCell>{c.account ?? <span className="text-muted-foreground">Same as name</span>}</TableCell>
                  <TableCell className="text-right tabular-nums">{u.total}</TableCell>
                  <TableCell className="text-right tabular-nums">{u.active}</TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-1">
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Edit ${c.name}`}
                        onClick={() => setDialog({ open: true, customer: c })}
                      >
                        <PencilIcon />
                      </Button>
                      {u.total ? (
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <span tabIndex={0}>
                              <Button variant="ghost" size="icon-sm" disabled aria-label={`Delete ${c.name}`}>
                                <Trash2Icon />
                              </Button>
                            </span>
                          </TooltipTrigger>
                          <TooltipContent>
                            {u.total} project{u.total === 1 ? ' uses' : 's use'} this customer. Move {u.total === 1 ? 'it' : 'them'} to
                            another customer first.
                          </TooltipContent>
                        </Tooltip>
                      ) : (
                        <Button variant="ghost" size="icon-sm" aria-label={`Delete ${c.name}`} onClick={() => remove(c)}>
                          <Trash2Icon />
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              )
            })}
            {!rows.length && (
              <TableRow>
                <TableCell colSpan={5} className="h-24 text-center text-muted-foreground">
                  {list.length ? 'No customers match the search.' : 'No customers yet. Add the first one.'}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
      <CustomerDialog
        open={dialog.open}
        onOpenChange={(open) => setDialog((d) => ({ ...d, open }))}
        customer={dialog.customer}
        customers={list}
        groups={groups}
      />
      {confirmDialog}
    </div>
  )
}
