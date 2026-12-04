import { useState } from 'react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldContent, FieldDescription, FieldGroup, FieldLabel, FieldLegend, FieldSet } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { stamp } from '@/lib/xlsx'
import { reportFileName } from './metrics'
import { buildReport, downloadBlob, type ReportInput, type ReportSections } from './report'

const SECTIONS: { key: keyof ReportSections; label: string; description: string }[] = [
  { key: 'customers', label: 'Customers & growth', description: 'Revenue by customer and growth vs last year.' },
  { key: 'wins', label: 'New wins', description: 'Opportunities won this year.' },
  { key: 'pipeline', label: 'Pipeline', description: 'Open opportunities by stage and the top deals.' },
  { key: 'risks', label: 'Delivery risks', description: 'Projects in Work at Risk and revenue still to bill.' },
]

/** Options for the management-review PowerPoint; builds and downloads it. */
export function ReportDialog({
  open,
  onOpenChange,
  data,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  data: Omit<ReportInput, 'title' | 'subtitle' | 'sections'>
}) {
  const [title, setTitle] = useState('SAS India Revenue Status')
  const [subtitle, setSubtitle] = useState('Management Review')
  const [sections, setSections] = useState<ReportSections>({ customers: true, wins: true, pipeline: true, risks: true })
  const [busy, setBusy] = useState(false)

  const generate = async () => {
    setBusy(true)
    try {
      const deckTitle = title.trim() || 'SAS India Revenue Status'
      const blob = await buildReport({ ...data, title: deckTitle, subtitle: subtitle.trim(), sections })
      downloadBlob(blob, reportFileName(deckTitle, data.year, stamp()))
      toast.success('Report ready')
      onOpenChange(false)
    } catch (e) {
      toast.error(`The report could not be built: ${e instanceof Error ? e.message : String(e)}`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Generate report · FY {data.year}</DialogTitle>
          <DialogDescription>
            Management-review PowerPoint. Revenue status is always included. The report covers the whole practice; dashboard filters are ignored.
          </DialogDescription>
        </DialogHeader>
        <FieldGroup>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="report-title">Deck title</FieldLabel>
              <Input id="report-title" value={title} onChange={(e) => setTitle(e.target.value)} />
            </Field>
            <Field>
              <FieldLabel htmlFor="report-subtitle">Subtitle</FieldLabel>
              <Input id="report-subtitle" value={subtitle} onChange={(e) => setSubtitle(e.target.value)} />
            </Field>
          </div>
          <FieldSet>
            <FieldLegend variant="label">Optional sections</FieldLegend>
            <FieldGroup className="gap-3">
              {SECTIONS.map((s) => (
                <Field key={s.key} orientation="horizontal">
                  <Checkbox
                    id={`report-${s.key}`}
                    checked={sections[s.key]}
                    onCheckedChange={(v) => setSections({ ...sections, [s.key]: v === true })}
                  />
                  <FieldContent>
                    <FieldLabel htmlFor={`report-${s.key}`}>{s.label}</FieldLabel>
                    <FieldDescription>{s.description}</FieldDescription>
                  </FieldContent>
                </Field>
              ))}
            </FieldGroup>
          </FieldSet>
        </FieldGroup>
        <DialogFooter>
          <Button variant="outline" disabled={busy} onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button disabled={busy} onClick={generate}>
            {busy && <Spinner data-icon="inline-start" />}
            {busy ? 'Building slides…' : 'Generate report'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
