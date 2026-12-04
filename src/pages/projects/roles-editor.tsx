import { LockIcon, PlusIcon, RotateCcwIcon, Trash2Icon } from 'lucide-react'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { FieldError } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from '@/components/ui/input-group'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { fiscalPeriod, type FiscalIndex } from '@/domain/calendar'
import { MO, dshort, full, money, monthIndex, num, sum, yearOf } from '@/domain/format'
import { weeklyAmount } from '@/domain/projections'
import { cn } from '@/lib/utils'
import { roleDraft, toRoleInputs, type DraftErrors, type PreviewMonth, type RoleDraft } from './form'

const ROLE_NAMES = [
  'Project Manager',
  'Technical Manager',
  'Technical Lead',
  'Software Engineer',
  'Senior Software Engineer',
  'Test Engineer',
  'Hardware Engineer',
  'Systems Engineer',
]

/** Editable pricing roles (role × headcount × rate × hours/day between two dates). */
export function RolesEditor({
  rows,
  errors,
  onChange,
  defaultStart,
  defaultEnd,
}: {
  rows: RoleDraft[]
  errors: DraftErrors
  onChange: (rows: RoleDraft[]) => void
  defaultStart: string
  defaultEnd: string
}) {
  const set = (key: string, patch: Partial<RoleDraft>) => onChange(rows.map((r) => (r.key === key ? { ...r, ...patch } : r)))
  const add = () => {
    const last = rows.at(-1)
    onChange([
      ...rows,
      {
        ...roleDraft(),
        rate: last?.rate ?? '',
        start_date: last?.start_date || defaultStart,
        end_date: last?.end_date || defaultEnd,
      },
    ])
  }

  return (
    <div className="flex flex-col gap-2">
      <datalist id="project-role-names">
        {ROLE_NAMES.map((n) => (
          <option key={n} value={n} />
        ))}
      </datalist>
      {rows.length > 0 && (
        <div className="rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="min-w-44">Role</TableHead>
                <TableHead className="w-20 text-right">People</TableHead>
                <TableHead className="w-24 text-right">Rate $/hr</TableHead>
                <TableHead className="w-20 text-right">Hrs/day</TableHead>
                <TableHead className="w-36">Start</TableHead>
                <TableHead className="w-36">End</TableHead>
                <TableHead className="text-right">Per week</TableHead>
                <TableHead className="w-10">
                  <span className="sr-only">Remove</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r, i) => {
                const err = errors[`role:${r.key}`]
                const [input] = toRoleInputs([r])
                const weekly = input ? weeklyAmount(input) : 0
                return [
                  <TableRow key={r.key} className={cn(err && 'border-b-0')}>
                    <TableCell>
                      <Input
                        aria-label={`Role ${i + 1}`}
                        list="project-role-names"
                        placeholder="Role"
                        value={r.role}
                        aria-invalid={!!err && !r.role.trim()}
                        onChange={(e) => set(r.key, { role: e.target.value })}
                      />
                    </TableCell>
                    <TableCell>
                      <Input
                        aria-label={`People, role ${i + 1}`}
                        inputMode="numeric"
                        className="text-right tabular-nums"
                        value={r.headcount}
                        aria-invalid={!!err && !((num(r.headcount) ?? 0) > 0)}
                        onChange={(e) => set(r.key, { headcount: e.target.value })}
                      />
                    </TableCell>
                    <TableCell>
                      <Input
                        aria-label={`Rate per hour, role ${i + 1}`}
                        inputMode="decimal"
                        placeholder="32"
                        className="text-right tabular-nums"
                        value={r.rate}
                        aria-invalid={!!err && !((num(r.rate) ?? 0) > 0)}
                        onChange={(e) => set(r.key, { rate: e.target.value })}
                      />
                    </TableCell>
                    <TableCell>
                      <Input
                        aria-label={`Hours per day, role ${i + 1}`}
                        inputMode="decimal"
                        className="text-right tabular-nums"
                        value={r.hours_per_day}
                        onChange={(e) => set(r.key, { hours_per_day: e.target.value })}
                      />
                    </TableCell>
                    <TableCell>
                      <Input
                        aria-label={`Start, role ${i + 1}`}
                        type="date"
                        value={r.start_date}
                        aria-invalid={!!err && !r.start_date}
                        onChange={(e) => set(r.key, { start_date: e.target.value })}
                      />
                    </TableCell>
                    <TableCell>
                      <Input
                        aria-label={`End, role ${i + 1}`}
                        type="date"
                        value={r.end_date}
                        aria-invalid={!!err && (!r.end_date || r.end_date < r.start_date)}
                        onChange={(e) => set(r.key, { end_date: e.target.value })}
                      />
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{weekly ? money(weekly) : '–'}</TableCell>
                    <TableCell>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Remove role ${i + 1}`}
                        onClick={() => onChange(rows.filter((x) => x.key !== r.key))}
                      >
                        <Trash2Icon />
                      </Button>
                    </TableCell>
                  </TableRow>,
                  err && (
                    <TableRow key={`${r.key}-error`} className="hover:bg-transparent">
                      <TableCell colSpan={8} className="pt-0">
                        <FieldError>{err}</FieldError>
                      </TableCell>
                    </TableRow>
                  ),
                ]
              })}
            </TableBody>
          </Table>
        </div>
      )}
      <div>
        <Button type="button" variant="outline" size="sm" onClick={add}>
          <PlusIcon />
          Add role
        </Button>
      </div>
    </div>
  )
}

/** Projection per billing period, grouped by year. Open months can be overridden; months with an actual are locked. */
export function ProjectionPreview({
  months,
  fi,
  onOverride,
}: {
  months: PreviewMonth[]
  fi: FiscalIndex
  onOverride: (month: string, value: number | null) => void
}) {
  if (!months.length) {
    return <p className="text-sm text-muted-foreground">No projections yet. Add roles with headcount, rate and dates to calculate them.</p>
  }
  const years = [...new Set(months.map((m) => yearOf(m.month)))]
  return (
    <div className="flex flex-col gap-4">
      {years.map((y) => {
        const list = months.filter((m) => yearOf(m.month) === y)
        return (
          <div key={y} className="flex flex-col gap-2">
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-medium">{y}</span>
              <span className="text-sm text-muted-foreground tabular-nums">{money(sum(list.map((m) => m.value)))}</span>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
              {list.map((m) => (
                <PreviewCell key={m.month} m={m} fi={fi} onOverride={onOverride} />
              ))}
            </div>
          </div>
        )
      })}
    </div>
  )
}

function PreviewCell({ m, fi, onOverride }: { m: PreviewMonth; fi: FiscalIndex; onOverride: (month: string, value: number | null) => void }) {
  const i = monthIndex(m.month)
  const p = fiscalPeriod(fi, yearOf(m.month), i)
  const locked = m.actual != null
  const commit = (text: string) => {
    const v = num(text)
    onOverride(m.month, v == null || v === m.calc ? null : Math.round(v * 100) / 100)
  }
  return (
    <div className={cn('flex flex-col gap-1.5 rounded-lg border p-2', m.override != null && 'border-primary bg-accent', locked && 'bg-muted')}>
      <div className="flex items-baseline justify-between gap-1 text-xs">
        <span className="font-medium">{MO[i]}</span>
        <span className="text-muted-foreground">
          {dshort(p.start)} – {dshort(p.end)}
        </span>
      </div>
      {locked ? (
        <div className="flex h-8 items-center justify-between gap-1 text-sm tabular-nums">
          <Badge variant="secondary">
            <LockIcon />
            Actual
          </Badge>
          {full(m.actual)}
        </div>
      ) : (
        <InputGroup>
          <InputGroupInput
            key={`${m.month}:${m.value}`}
            aria-label={`Projection ${MO[i]} ${yearOf(m.month)}`}
            inputMode="decimal"
            className="text-right tabular-nums"
            defaultValue={full(m.value)}
            onBlur={(e) => commit(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== 'Enter') return
              e.preventDefault()
              e.currentTarget.blur()
            }}
          />
          {m.override != null && (
            <InputGroupAddon align="inline-end">
              <InputGroupButton size="icon-xs" aria-label="Use the calculated value" title={`Calculated: ${full(m.calc)}`} onClick={() => onOverride(m.month, null)}>
                <RotateCcwIcon />
              </InputGroupButton>
            </InputGroupAddon>
          )}
        </InputGroup>
      )}
    </div>
  )
}
