import { useState } from 'react'
import { LockIcon, PencilIcon } from 'lucide-react'
import { toast } from 'sonner'

import { YearSelect } from '@/components/app/year-select'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { saveTarget } from '@/data/mutations'
import type { BillingPeriod } from '@/domain/calendar'
import { MO, TODAY, dshort, full, money, num, pct } from '@/domain/format'
import { cn } from '@/lib/utils'

/** Yearly practice target with the forecast against it, and an edit dialog. */
export function TargetCard({
  year,
  years,
  onYear,
  target,
  forecast,
}: {
  year: number
  years: number[]
  onYear: (year: number) => void
  target: number
  forecast: number
}) {
  const [editing, setEditing] = useState(false)
  // Bumped on every opening so the dialog starts from the saved target.
  const [opened, setOpened] = useState(0)
  return (
    <Card>
      <CardHeader>
        <CardDescription>SAS India revenue target · FY {year}</CardDescription>
        <CardTitle className="text-3xl tabular-nums">{target ? `$${full(target)}` : 'Not set'}</CardTitle>
        <CardAction className="flex items-center gap-2">
          <YearSelect value={year} years={years} onChange={onYear} />
          <Button
            variant="outline"
            onClick={() => {
              setOpened((n) => n + 1)
              setEditing(true)
            }}
          >
            <PencilIcon />
            Edit target
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent>
        {target > 0 ? (
          <dl className="grid gap-4 sm:grid-cols-3">
            <div>
              <dt className="text-xs text-muted-foreground">Forecast (actual + projected)</dt>
              <dd className="text-xl font-semibold tabular-nums">{money(forecast)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Of target</dt>
              <dd className="text-xl font-semibold tabular-nums">{pct(forecast, target)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Monthly target</dt>
              <dd className="text-xl font-semibold tabular-nums">{money(target / 12)}</dd>
            </div>
          </dl>
        ) : (
          <p className="text-sm text-muted-foreground">
            Set the target to compare it with the forecast of {money(forecast)} for FY {year}.
          </p>
        )}
      </CardContent>
      <TargetDialog key={`${year}:${opened}`} open={editing} onOpenChange={setEditing} year={year} target={target} />
    </Card>
  )
}

function TargetDialog({ open, onOpenChange, year, target }: { open: boolean; onOpenChange: (open: boolean) => void; year: number; target: number }) {
  const [value, setValue] = useState(target ? String(target) : '')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const save = async () => {
    const v = num(value)
    if (v == null || !(v > 0)) {
      setError('Enter the target amount in USD, e.g. 6000000.')
      return
    }
    setBusy(true)
    try {
      await saveTarget(year, v)
      toast.success(`Target for FY ${year} saved`)
      onOpenChange(false)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form
          className="flex flex-col gap-4"
          noValidate
          onSubmit={(e) => {
            e.preventDefault()
            void save()
          }}
        >
          <DialogHeader>
            <DialogTitle>Revenue target FY {year}</DialogTitle>
            <DialogDescription>The practice-wide target for the calendar year, in USD.</DialogDescription>
          </DialogHeader>
          <Field data-invalid={!!error}>
            <FieldLabel htmlFor="target-amount">Target (USD)</FieldLabel>
            <Input
              id="target-amount"
              autoFocus
              inputMode="decimal"
              placeholder="6000000"
              className="tabular-nums"
              value={value}
              aria-invalid={!!error}
              onChange={(e) => {
                setValue(e.target.value)
                setError('')
              }}
            />
            <FieldError>{error}</FieldError>
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy && <Spinner />}
              Save target
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** The 12 billing periods of a year: dates, working days, current period and month close. */
export function BillingStrip({ year, periods }: { year: number; periods: BillingPeriod[] }) {
  const today = TODAY()
  const finance = periods.every((p) => p.source === 'finance')
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2">
          Billing calendar FY {year}
          <Badge variant={finance ? 'secondary' : 'outline'}>{finance ? 'Finance schedule' : 'Generated: last Saturday of month'}</Badge>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <ol className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6 xl:grid-cols-12">
          {periods.map((p) => {
            const current = p.start <= today && today <= p.end
            return (
              <li
                key={p.month}
                aria-current={current ? 'date' : undefined}
                className={cn('flex flex-col gap-0.5 rounded-lg border p-2 text-xs', current && 'border-primary bg-accent', p.closed && 'bg-muted')}
              >
                <span className="flex items-center justify-between gap-1 text-sm font-medium">
                  {MO[p.index]}
                  {p.closed && <LockIcon className="size-3 text-muted-foreground" aria-label="Closed" />}
                </span>
                <span className="text-muted-foreground tabular-nums">
                  {dshort(p.start)} – {dshort(p.end)}
                </span>
                <span className="tabular-nums">
                  {p.workdays} days{p.closed ? ' · closed' : ''}
                </span>
              </li>
            )
          })}
        </ol>
      </CardContent>
    </Card>
  )
}
