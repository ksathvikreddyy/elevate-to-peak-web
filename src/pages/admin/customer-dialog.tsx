import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { saveCustomer } from '@/data/mutations'
import type { Customer } from '@/domain/types'

/** Add (customer null) or edit a customer. */
export function CustomerDialog({
  open,
  onOpenChange,
  customer,
  customers,
  groups,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  customer: Customer | null
  customers: Customer[]
  groups: string[]
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <CustomerForm customer={customer} customers={customers} groups={groups} onDone={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  )
}

function CustomerForm({
  customer,
  customers,
  groups,
  onDone,
}: {
  customer: Customer | null
  customers: Customer[]
  groups: string[]
  onDone: () => void
}) {
  const [name, setName] = useState(customer?.name ?? '')
  const [account, setAccount] = useState(customer?.account ?? '')
  const [submitted, setSubmitted] = useState(false)
  const [saving, setSaving] = useState(false)

  const n = name.trim()
  const a = account.trim()
  const taken = customers.some((c) => c.id !== customer?.id && c.name.toLowerCase() === n.toLowerCase())
  const nameError = !n ? 'Enter the customer name.' : taken ? 'Another customer already has this name.' : null
  const q = a.toLowerCase()
  const suggestions = groups.filter((g) => g !== a && (!q || g.toLowerCase().includes(q))).slice(0, 6)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setSubmitted(true)
    if (nameError) return
    setSaving(true)
    try {
      // An account group equal to the name is the default, so store it as not set.
      await saveCustomer(customer?.id ?? null, { name: n, account: a && a !== n ? a : null })
      toast.success(customer ? 'Customer saved.' : 'Customer added.')
      onDone()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle>{customer ? 'Edit customer' : 'Add customer'}</DialogTitle>
        <DialogDescription>The account group combines customers in reports.</DialogDescription>
      </DialogHeader>
      <FieldGroup>
        <Field data-invalid={submitted && !!nameError}>
          <FieldLabel htmlFor="customer-name">Name *</FieldLabel>
          <Input
            id="customer-name"
            value={name}
            autoFocus
            aria-invalid={submitted && !!nameError}
            onChange={(e) => setName(e.target.value)}
          />
          {submitted && <FieldError>{nameError}</FieldError>}
        </Field>
        <Field>
          <FieldLabel htmlFor="customer-account">Account group</FieldLabel>
          <Input id="customer-account" value={account} placeholder="Same as customer name" onChange={(e) => setAccount(e.target.value)} />
          <FieldDescription>Leave empty to report the customer under its own name.</FieldDescription>
          {suggestions.length > 0 && (
            <div className="flex flex-wrap items-center gap-1">
              <span className="text-xs text-muted-foreground">Existing groups:</span>
              {suggestions.map((g) => (
                <Button key={g} type="button" variant="outline" size="xs" onClick={() => setAccount(g)}>
                  {g}
                </Button>
              ))}
            </div>
          )}
        </Field>
      </FieldGroup>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={saving}>
          {saving && <Spinner />}
          {customer ? 'Save' : 'Add customer'}
        </Button>
      </DialogFooter>
    </form>
  )
}
