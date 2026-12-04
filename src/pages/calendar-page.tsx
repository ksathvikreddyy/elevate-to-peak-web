import { useMemo, useState } from 'react'
import { InfoIcon, PencilIcon, SaveIcon, XIcon } from 'lucide-react'
import { toast } from 'sonner'

import { useConfirm } from '@/components/app/confirm-dialog'
import { KpiCard, KpiGrid } from '@/components/app/kpi-card'
import { PageHeader } from '@/components/app/page-header'
import { PageError, PageLoading } from '@/components/app/page-state'
import { YearSelect } from '@/components/app/year-select'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { Switch } from '@/components/ui/switch'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { saveFiscalMonth, setMonthClosed } from '@/data/mutations'
import { useAppData } from '@/data/queries'
import { fiscalCalendar, type BillingPeriod } from '@/domain/calendar'
import { CURRENT_YEAR, dshort, fmtDate, monthLabel, TODAY } from '@/domain/format'
import { yearList } from '@/domain/revenue'
import {
  changedMonths,
  draftOf,
  periodErrors,
  periodOn,
  stagedIndex,
  type DateDraft,
  type DateField,
} from '@/pages/admin/admin'
import { cn } from '@/lib/utils'

const DEADLINES: { field: DateField; key: 'proformaDate' | 'vitalDate' | 'customerDate'; label: string }[] = [
  { field: 'proforma_date', key: 'proformaDate', label: 'Proforma date' },
  { field: 'vital_date', key: 'vitalDate', label: 'VITAL date' },
  { field: 'customer_date', key: 'customerDate', label: 'Customer invoice date' },
]

export function CalendarPage() {
  const data = useAppData()
  const { fi } = data
  const [year, setYear] = useState(CURRENT_YEAR)
  const [editing, setEditing] = useState(false)
  const [drafts, setDrafts] = useState<Record<string, DateDraft>>({})
  const [saving, setSaving] = useState(false)
  const [busy, setBusy] = useState<Set<string>>(new Set())
  const { confirm, dialog } = useConfirm()

  const years = useMemo(
    () => [...new Set([...yearList(data.revenueRows, data.targets), CURRENT_YEAR() + 1])].sort((a, b) => a - b),
    [data.revenueRows, data.targets],
  )
  const staged = useMemo(() => stagedIndex(fi, drafts), [fi, drafts])
  const changes = useMemo(() => changedMonths(fi, drafts), [fi, drafts])
  // A period end also moves the start of the next month, so check every year touched and the one after.
  const errors = useMemo(() => {
    const ys = new Set<number>([year])
    for (const m of Object.keys(drafts)) ys.add(Number(m.slice(0, 4))).add(Number(m.slice(0, 4)) + 1)
    return Object.assign({}, ...[...ys].map((y) => periodErrors(fiscalCalendar(staged, y)))) as Record<string, string>
  }, [staged, drafts, year])

  if (data.isLoading) return <PageLoading />
  if (data.error) return <PageError error={data.error} />

  const rows = fiscalCalendar(editing ? staged : fi, year)
  const saved = fiscalCalendar(fi, year)
  const current = periodOn(fi, TODAY())
  const withFinance = saved.filter((r) => {
    const f = fi.get(r.month)
    return !!(f?.period_start || f?.period_end)
  }).length
  const errorCount = Object.keys(errors).length

  const draft = (month: string) => drafts[month] ?? draftOf(fi.get(month))
  const setField = (month: string, field: DateField, value: string) =>
    setDrafts((d) => ({ ...d, [month]: { ...(d[month] ?? draftOf(fi.get(month))), [field]: value } }))
  const clearPeriod = (month: string) =>
    setDrafts((d) => ({ ...d, [month]: { ...(d[month] ?? draftOf(fi.get(month))), period_start: '', period_end: '' } }))

  function stopEditing() {
    setDrafts({})
    setEditing(false)
  }

  async function save() {
    if (errorCount) {
      toast.error('Some periods end before they start. Fix the dates first.')
      return
    }
    setSaving(true)
    let done = 0
    try {
      for (const row of changes) {
        await saveFiscalMonth(row)
        done++
      }
      toast.success(`Saved dates for ${done} month${done === 1 ? '' : 's'}.`)
      stopEditing()
    } catch (e) {
      toast.error(`${done ? `${done} month${done === 1 ? '' : 's'} saved. ` : ''}${e instanceof Error ? e.message : String(e)}`)
    } finally {
      setSaving(false)
    }
  }

  async function toggleClosed(r: BillingPeriod, closed: boolean) {
    const label = monthLabel(r.month)
    const ok = await confirm(
      closed
        ? {
            title: `Close ${label}?`,
            description:
              'Once the month is closed, its actuals count instead of projections in the dashboard, forecast and reports. Check that all actuals for the month are entered.',
            confirmLabel: 'Close month',
          }
        : {
            title: `Reopen ${label}?`,
            description: 'Projections count again for this month until it is closed.',
            confirmLabel: 'Reopen month',
          },
    )
    if (!ok) return
    setBusy((s) => new Set(s).add(r.month))
    try {
      await setMonthClosed(r.month, closed)
      toast.success(`${label} ${closed ? 'closed' : 'reopened'}.`)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy((s) => {
        const n = new Set(s)
        n.delete(r.month)
        return n
      })
    }
  }

  const dateInput = (month: string, field: DateField, label: string, invalid = false) => (
    <Input
      type="date"
      className="h-8 w-36"
      aria-label={`${label} ${monthLabel(month)}`}
      aria-invalid={invalid}
      value={draft(month)[field]}
      onChange={(e) => setField(month, field, e.target.value)}
    />
  )
  const ruleHint = (value: string, effective: string) =>
    !value && <div className="text-xs text-muted-foreground">Rule: {dshort(effective)}</div>

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Billing calendar"
        description="Finance billing periods and month close. Periods end on the last Saturday of the month unless Finance dates are entered."
        actions={
          <>
            <YearSelect value={year} years={years} onChange={setYear} />
            {editing ? (
              <>
                <Button variant="outline" onClick={stopEditing} disabled={saving}>
                  <XIcon data-icon="inline-start" />
                  Discard
                </Button>
                <Button onClick={save} disabled={saving || !changes.length || !!errorCount}>
                  {saving ? <Spinner data-icon="inline-start" /> : <SaveIcon data-icon="inline-start" />}
                  Save{changes.length ? ` (${changes.length})` : ''}
                </Button>
              </>
            ) : (
              <Button variant="outline" onClick={() => setEditing(true)}>
                <PencilIcon data-icon="inline-start" />
                Edit dates
              </Button>
            )}
          </>
        }
      />
      <KpiGrid className="lg:grid-cols-3 xl:grid-cols-3">
        <KpiCard label={`Months closed FY ${year}`} value={`${saved.filter((r) => r.closed).length} of 12`} sub="Actuals count for closed months" />
        <KpiCard label="Months with Finance dates" value={withFinance} sub="Other months follow the last-Saturday rule" />
        <KpiCard
          label="Current period"
          value={current ? monthLabel(current.month) : '–'}
          sub={current ? `${fmtDate(current.start)} – ${fmtDate(current.end)} · ${current.workdays} working days` : undefined}
        />
      </KpiGrid>
      {editing && (
        <Alert>
          <InfoIcon />
          <AlertDescription>
            Enter the dates from Finance. Leave the period dates empty to use the rule: a period starts the day after the previous one ends and
            ends on the last Saturday of the month. Changes are saved when you click Save.
          </AlertDescription>
        </Alert>
      )}
      <div className="rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Month</TableHead>
              <TableHead>Period start</TableHead>
              <TableHead>Period end</TableHead>
              <TableHead>Source</TableHead>
              <TableHead className="text-right">Working days</TableHead>
              <TableHead>Proforma</TableHead>
              <TableHead>VITAL</TableHead>
              <TableHead>Customer invoice</TableHead>
              <TableHead>Month close</TableHead>
              {editing && (
                <TableHead>
                  <span className="sr-only">Actions</span>
                </TableHead>
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => {
              const isCurrent = current?.month === r.month
              const d = draft(r.month)
              const error = editing ? errors[r.month] : undefined
              return (
                <TableRow key={r.month} className={cn(isCurrent && 'bg-muted/50')}>
                  <TableCell className="font-medium">
                    <div className="flex items-center gap-2">
                      {monthLabel(r.month)}
                      {isCurrent && <Badge>Current</Badge>}
                    </div>
                  </TableCell>
                  <TableCell className="tabular-nums">
                    {editing ? (
                      <>
                        {dateInput(r.month, 'period_start', 'Period start')}
                        {ruleHint(d.period_start, r.start)}
                      </>
                    ) : (
                      dshort(r.start)
                    )}
                  </TableCell>
                  <TableCell className="tabular-nums">
                    {editing ? (
                      <>
                        {dateInput(r.month, 'period_end', 'Period end', !!error)}
                        {ruleHint(d.period_end, r.end)}
                        {error && <div className="text-xs text-destructive">{error}</div>}
                      </>
                    ) : (
                      dshort(r.end)
                    )}
                  </TableCell>
                  <TableCell>
                    {r.source === 'finance' ? <Badge variant="secondary">Finance</Badge> : <Badge variant="outline">Rule</Badge>}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{error ? '–' : r.workdays}</TableCell>
                  {DEADLINES.map(({ field, key, label }) => {
                    const v = r[key]
                    return (
                      <TableCell key={field} className="tabular-nums">
                        {editing ? dateInput(r.month, field, label) : v ? dshort(v) : <span className="text-muted-foreground">–</span>}
                      </TableCell>
                    )
                  })}
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <Switch
                        checked={r.closed}
                        disabled={busy.has(r.month)}
                        aria-label={`Closed ${monthLabel(r.month)}`}
                        onCheckedChange={(checked) => toggleClosed(r, checked)}
                      />
                      {r.closed ? (
                        <Badge variant="secondary">Closed{r.closedAt ? ` ${fmtDate(r.closedAt)}` : ''}</Badge>
                      ) : (
                        <span className="text-muted-foreground">Open</span>
                      )}
                    </div>
                  </TableCell>
                  {editing && (
                    <TableCell>
                      <Button
                        variant="ghost"
                        size="xs"
                        disabled={!d.period_start && !d.period_end}
                        onClick={() => clearPeriod(r.month)}
                      >
                        Use rule
                      </Button>
                    </TableCell>
                  )}
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </div>
      {dialog}
    </div>
  )
}
