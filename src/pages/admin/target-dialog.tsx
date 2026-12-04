import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { saveTarget } from '@/data/mutations'
import { full, money, num } from '@/domain/format'
import { targetOf } from '@/domain/revenue'
import type { RevenueTarget } from '@/domain/types'

/** Set or change the target of a year. year null = the user picks the year (defaultYear prefilled). */
export function TargetDialog({
  open,
  onOpenChange,
  year,
  defaultYear,
  targets,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  year: number | null
  defaultYear: number
  targets: RevenueTarget[]
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <TargetForm year={year} defaultYear={defaultYear} targets={targets} onDone={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  )
}

function TargetForm({
  year,
  defaultYear,
  targets,
  onDone,
}: {
  year: number | null
  defaultYear: number
  targets: RevenueTarget[]
  onDone: () => void
}) {
  const initial = targetOf(targets, year ?? defaultYear)
  const [yearText, setYearText] = useState(String(year ?? defaultYear))
  const [amountText, setAmountText] = useState(initial ? full(initial) : '')
  const [submitted, setSubmitted] = useState(false)
  const [saving, setSaving] = useState(false)

  const y = Number(yearText)
  const yearError = Number.isInteger(y) && y >= 2000 && y <= 2100 ? null : 'Enter a year between 2000 and 2100.'
  const amount = num(amountText)
  const amountError = amount == null ? 'Enter the target amount.' : amount <= 0 ? 'The target must be more than zero.' : null
  const existing = year == null && !yearError ? targetOf(targets, y) : 0

  async function submit(e: FormEvent) {
    e.preventDefault()
    setSubmitted(true)
    if (yearError || amountError || amount == null) return
    setSaving(true)
    try {
      await saveTarget(y, amount)
      toast.success(`FY ${y} target set to ${money(amount)}.`)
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
        <DialogTitle>{year == null ? 'Set target' : `${initial ? 'Edit' : 'Set'} FY ${year} target`}</DialogTitle>
        <DialogDescription>Yearly revenue target for the practice, in USD.</DialogDescription>
      </DialogHeader>
      <FieldGroup>
        {year == null && (
          <Field data-invalid={submitted && !!yearError}>
            <FieldLabel htmlFor="target-year">Year *</FieldLabel>
            <Input
              id="target-year"
              inputMode="numeric"
              value={yearText}
              aria-invalid={submitted && !!yearError}
              onChange={(e) => setYearText(e.target.value)}
            />
            {existing > 0 && <FieldDescription>Replaces the current target of {money(existing)}.</FieldDescription>}
            {submitted && <FieldError>{yearError}</FieldError>}
          </Field>
        )}
        <Field data-invalid={submitted && !!amountError}>
          <FieldLabel htmlFor="target-amount">Target (USD) *</FieldLabel>
          <Input
            id="target-amount"
            inputMode="decimal"
            value={amountText}
            placeholder="$6,000,000"
            autoFocus
            aria-invalid={submitted && !!amountError}
            onChange={(e) => setAmountText(e.target.value)}
            onBlur={() => amount != null && amount > 0 && setAmountText(full(amount))}
          />
          <FieldDescription>{amount != null && amount > 0 ? `${money(amount / 12)} per month` : 'For example 6,000,000'}</FieldDescription>
          {submitted && <FieldError>{amountError}</FieldError>}
        </Field>
      </FieldGroup>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={saving}>
          {saving && <Spinner />}
          Save target
        </Button>
      </DialogFooter>
    </form>
  )
}
