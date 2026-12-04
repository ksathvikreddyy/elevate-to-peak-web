import { useMemo, useState } from 'react'
import { toast } from 'sonner'

import { useConfirm } from '@/components/app/confirm-dialog'
import { PageError } from '@/components/app/page-state'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel, FieldLegend, FieldSeparator, FieldSet } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { Spinner } from '@/components/ui/spinner'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Textarea } from '@/components/ui/textarea'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { deleteProject, replaceProjectRoles, saveCustomer, saveProfile, saveProjections, saveProject } from '@/data/mutations'
import { useAppData, useCustomers, useProfiles, useRoles } from '@/data/queries'
import type { FiscalIndex } from '@/domain/calendar'
import { TODAY, fmtDate, full, monthLabel } from '@/domain/format'
import { planProjections, type PlanChange } from '@/domain/projections'
import type { RevenueIndex } from '@/domain/revenue'
import {
  DELIVERY_MODELS,
  OPEN_STAGES,
  PROJECT_STATUSES,
  PROJECT_TYPES,
  STAGES,
  defaultProb,
  type Customer,
  type PipelineStage,
  type Profile,
  type Project,
  type ProjectRole,
  type ProjectStatus,
  type ProjectType,
} from '@/domain/types'
import { cn } from '@/lib/utils'
import { CreatablePicker, type PickerOption } from '@/pages/projects/creatable-picker'
import {
  WIN_PROBS,
  draftFromProject,
  initialOverrides,
  previewMonths,
  projectValues,
  roleDraft,
  roleHeadcount,
  rolesFromDb,
  sameRoles,
  toRoleInputs,
  validateDraft,
  withRoleDates,
  withStage,
  withStatus,
  type DraftErrors,
  type ProjectDraft,
  type RoleDraft,
} from '@/pages/projects/form'
import { ProjectionPreview, RolesEditor } from '@/pages/projects/roles-editor'

/**
 * Add / edit a project or pipeline opportunity in a side sheet.
 * projectId null = new project. presetPipeline starts a new record as a pipeline opportunity.
 */
export function ProjectSheet({
  projectId,
  open,
  onOpenChange,
  presetPipeline,
}: {
  projectId: string | null
  open: boolean
  onOpenChange: (open: boolean) => void
  presetPipeline?: boolean
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="gap-0 data-[side=right]:w-full data-[side=right]:sm:max-w-4xl">
        {/* SheetContent unmounts when closed, so every opening starts from fresh form state. */}
        <SheetBody
          key={projectId ?? (presetPipeline ? 'new-pipeline' : 'new')}
          projectId={projectId}
          presetPipeline={!!presetPipeline}
          onClose={() => onOpenChange(false)}
        />
      </SheetContent>
    </Sheet>
  )
}

const titleOf = (projectId: string | null, presetPipeline: boolean) =>
  projectId ? 'Edit project' : presetPipeline ? 'Add pipeline opportunity' : 'Add project'

/** Waits for the data the form needs, then mounts the form with its initial state. */
function SheetBody({ projectId, presetPipeline, onClose }: { projectId: string | null; presetPipeline: boolean; onClose: () => void }) {
  const app = useAppData()
  const customers = useCustomers()
  const profiles = useProfiles()
  const roles = useRoles()
  const loading = app.isLoading || customers.isLoading || profiles.isLoading || roles.isLoading
  const error = app.error ?? customers.error ?? profiles.error ?? roles.error
  const project = projectId ? app.projects.find((p) => p.id === projectId) : undefined
  const [deleted, setDeleted] = useState(false)

  if (loading || error || (projectId && !project)) {
    return (
      <>
        <SheetHeader className="border-b">
          <SheetTitle>{titleOf(projectId, presetPipeline)}</SheetTitle>
          <SheetDescription>{loading ? 'Loading…' : deleted ? 'Deleted.' : 'Fields marked * are required.'}</SheetDescription>
        </SheetHeader>
        <div className="flex flex-col gap-4 p-4">
          {loading ? (
            <>
              <Skeleton className="h-9" />
              <Skeleton className="h-9" />
              <Skeleton className="h-40" />
            </>
          ) : (
            !deleted && <PageError error={error ?? new Error('This project no longer exists. Someone may have deleted it.')} />
          )}
        </div>
      </>
    )
  }

  return (
    <ProjectForm
      id={projectId}
      project={project}
      presetPipeline={presetPipeline}
      projects={app.projects}
      idx={app.idx}
      fi={app.fi}
      customers={customers.data ?? []}
      profiles={profiles.data ?? []}
      savedRoles={projectId ? (roles.data?.get(projectId) ?? NO_ROLES) : NO_ROLES}
      onClose={onClose}
      onDeleting={setDeleted}
    />
  )
}

const NO_ROLES: ProjectRole[] = []

function ProjectForm({
  id,
  project,
  presetPipeline,
  projects,
  idx,
  fi,
  customers,
  profiles,
  savedRoles,
  onClose,
  onDeleting,
}: {
  id: string | null
  project: Project | undefined
  presetPipeline: boolean
  projects: Project[]
  idx: RevenueIndex
  fi: FiscalIndex
  customers: Customer[]
  profiles: Profile[]
  savedRoles: ProjectRole[]
  onClose: () => void
  /** Lets the parent show a quiet state instead of "no longer exists" once the delete lands. */
  onDeleting: (deleting: boolean) => void
}) {
  const [d, setD] = useState<ProjectDraft>(() => draftFromProject(project, presetPipeline))
  const [rows, setRows] = useState<RoleDraft[]>(() => {
    const saved = rolesFromDb(savedRoles).map((r) => roleDraft(r))
    return saved.length || project ? saved : [roleDraft()]
  })
  const [overrides, setOverrides] = useState<Record<string, number>>(() => initialOverrides(id ? idx.get(id) : undefined))
  const [regen, setRegen] = useState(true)
  const [submitted, setSubmitted] = useState(false)
  const [busy, setBusy] = useState(false)
  // Id of a record inserted by an earlier attempt whose follow-up writes failed, so a retry updates it.
  const [createdId, setCreatedId] = useState<string | null>(null)
  const { confirm, dialog } = useConfirm()

  const recordId = id ?? createdId
  const current = recordId ? idx.get(recordId) : undefined
  const oldRoles = useMemo(() => rolesFromDb(savedRoles), [savedRoles])
  const newRoles = useMemo(() => toRoleInputs(rows), [rows])
  const preview = useMemo(() => previewMonths(current, oldRoles, newRoles, overrides, fi), [current, oldRoles, newRoles, overrides, fi])
  const errors: DraftErrors = useMemo(
    () => (submitted ? validateDraft(d, rows, projects, recordId) : {}),
    [submitted, d, rows, projects, recordId],
  )

  const set = (patch: Partial<ProjectDraft>) => setD((x) => ({ ...x, ...patch }))
  const setRoles = (next: RoleDraft[]) => {
    setRows(next)
    setD((x) => withRoleDates(x, next))
  }
  const setOverride = (month: string, value: number | null) =>
    setOverrides((o) => {
      const n = { ...o }
      if (value == null) delete n[month]
      else n[month] = value
      return n
    })

  const customerOptions: PickerOption[] = customers.map((c) => ({
    value: c.id,
    label: c.name,
    hint: c.account && c.account !== c.name ? c.account : undefined,
  }))
  const customer = customers.find((c) => c.id === d.customer_id)
  const peopleOptions: PickerOption[] = [...profiles]
    .sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name))
    .map((p) => ({ value: p.id, label: p.name, hint: p.active ? undefined : 'Inactive' }))
  const addPerson = (name: string) => saveProfile(null, { name, email: null })
  const addCustomer = (name: string) => saveCustomer(null, { name, account: null })

  const pipe = d.status === 'Pipeline'
  const openStage = OPEN_STAGES.some((s) => s.stage === d.stage)
  const prob = d.win_prob ?? defaultProb(d.stage)
  const probOptions = WIN_PROBS.includes(prob) ? WIN_PROBS : [...WIN_PROBS, prob].sort((a, b) => a - b)
  const fromRoles = roleHeadcount(newRoles)

  const save = async () => {
    setSubmitted(true)
    const e = validateDraft(d, rows, projects, recordId)
    if (Object.keys(e).length) {
      toast.error('Check the highlighted fields.')
      return
    }
    const values = projectValues(d, project)
    const plan = regen ? planProjections(current, oldRoles, newRoles, overrides, fi) : []
    const rolesChanged = !sameRoles(oldRoles, newRoles)
    const summary = [
      customer?.name,
      d.status === 'Pipeline' ? `${values.status} · ${values.stage}` : values.status,
      values.type,
      `${newRoles.length} role${newRoles.length === 1 ? '' : 's'}`,
      values.war && `WAR until ${fmtDate(values.war_end)}`,
    ]
      .filter(Boolean)
      .join(' · ')
    const ok = await confirm({
      title: recordId ? `Save changes to “${values.name}”?` : `Add “${values.name}”?`,
      description: summary,
      body: <PlanTable plan={plan} regen={regen} />,
      confirmLabel: recordId ? 'Confirm and save' : 'Confirm and add',
    })
    if (!ok) return
    setBusy(true)
    try {
      const pid = await saveProject(recordId, values)
      if (!recordId) setCreatedId(pid)
      if (rolesChanged) await replaceProjectRoles(pid, newRoles)
      if (plan.length) await saveProjections(pid, plan.map((c) => ({ month: c.month, projected: c.projected, projected_override: c.override })))
      const n = plan.length
      toast.success(`${recordId ? 'Saved' : 'Added'} ${values.name}${n ? ` · ${n} monthly projection${n === 1 ? '' : 's'} updated` : ''}`)
      onClose()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    if (!project) return
    const months = idx.get(project.id)?.size ?? 0
    const ok = await confirm({
      title: `Delete “${project.name}”?`,
      description: `This permanently removes the project, its pricing roles, ${months} revenue month${months === 1 ? '' : 's'} and its comments from every page. If the project only ended, set its status to Closed instead.`,
      confirmLabel: 'Delete project',
      destructive: true,
    })
    if (!ok) return
    setBusy(true)
    onDeleting(true)
    try {
      await deleteProject(project.id)
      toast.success(`Deleted ${project.name}`)
      onClose()
    } catch (err) {
      onDeleting(false)
      toast.error(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <SheetHeader className="border-b">
        <SheetTitle>{titleOf(id, presetPipeline)}</SheetTitle>
        <SheetDescription>
          {project ? `${project.customer_name} · last changed ${fmtDate(project.updated_at)}` : 'Fields marked * are required.'}
        </SheetDescription>
      </SheetHeader>

      <form
        id="project-form"
        noValidate
        className="flex-1 overflow-y-auto p-4"
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        <FieldGroup>
          <FieldSet>
            <FieldLegend>Project</FieldLegend>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field data-invalid={!!errors.name} className="sm:col-span-2">
                <FieldLabel htmlFor="project-name">Project name *</FieldLabel>
                <Input id="project-name" value={d.name} aria-invalid={!!errors.name} onChange={(e) => set({ name: e.target.value })} />
                <FieldError>{errors.name}</FieldError>
              </Field>
              <Field data-invalid={!!errors.customer_id}>
                <FieldLabel htmlFor="project-customer">Customer *</FieldLabel>
                <CreatablePicker
                  id="project-customer"
                  value={d.customer_id}
                  options={customerOptions}
                  onChange={(v) => set({ customer_id: v })}
                  onCreate={addCustomer}
                  placeholder="Choose a customer"
                  noun="customer"
                  invalid={!!errors.customer_id}
                />
                {customer && <FieldDescription>Account group: {customer.account ?? customer.name}</FieldDescription>}
                <FieldError>{errors.customer_id}</FieldError>
              </Field>
            </div>
          </FieldSet>

          <FieldSeparator />

          <FieldSet>
            <FieldLegend>Identifiers & status</FieldLegend>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field data-invalid={!!errors.opp_id}>
                <FieldLabel htmlFor="project-opp">Opportunity ID</FieldLabel>
                <Input
                  id="project-opp"
                  className="font-mono"
                  placeholder="O-1234567"
                  value={d.opp_id}
                  aria-invalid={!!errors.opp_id}
                  onChange={(e) => set({ opp_id: e.target.value })}
                />
                <FieldError>{errors.opp_id}</FieldError>
              </Field>
              <Field data-invalid={!!errors.ps_id}>
                <FieldLabel htmlFor="project-ps">PS ID</FieldLabel>
                <Input
                  id="project-ps"
                  className="font-mono"
                  inputMode="numeric"
                  placeholder="592060"
                  value={d.ps_id}
                  aria-invalid={!!errors.ps_id}
                  onChange={(e) => set({ ps_id: e.target.value.trim() })}
                />
                <FieldError>{errors.ps_id}</FieldError>
              </Field>
            </div>
            <Field>
              <FieldLabel id="project-status-label">Status *</FieldLabel>
              <ToggleGroup
                type="single"
                variant="outline"
                className="flex-wrap"
                aria-labelledby="project-status-label"
                value={d.status}
                onValueChange={(v) => v && setD((x) => withStatus(x, v as ProjectStatus))}
              >
                {PROJECT_STATUSES.map((s) => (
                  <ToggleGroupItem key={s} value={s}>
                    {s}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            </Field>
            {pipe && (
              <>
                <Field data-invalid={!!errors.stage}>
                  <FieldLabel id="project-stage-label">Pipeline stage</FieldLabel>
                  <ToggleGroup
                    type="single"
                    variant="outline"
                    className="flex-wrap"
                    aria-labelledby="project-stage-label"
                    value={d.stage ?? ''}
                    onValueChange={(v) => v && setD((x) => withStage(x, v as PipelineStage))}
                  >
                    {STAGES.map((s) => (
                      <ToggleGroupItem key={s.stage} value={s.stage}>
                        {s.stage}
                      </ToggleGroupItem>
                    ))}
                  </ToggleGroup>
                  <FieldDescription>
                    {d.stage === 'Won'
                      ? 'Saving moves this record to Confirmed; its projections start counting.'
                      : d.stage === 'Wash'
                        ? 'Saving closes this record and removes it from the pipeline.'
                        : 'Won moves the record to Confirmed and Wash to Closed when you save.'}
                  </FieldDescription>
                  <FieldError>{errors.stage}</FieldError>
                </Field>
                <div className="grid gap-4 sm:grid-cols-2">
                  {openStage && (
                    <Field>
                      <FieldLabel htmlFor="project-prob">Win probability</FieldLabel>
                      <Select value={String(prob)} onValueChange={(v) => set({ win_prob: Number(v) })}>
                        <SelectTrigger id="project-prob" className="w-full">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {probOptions.map((v) => (
                            <SelectItem key={v} value={String(v)}>
                              {v}%
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </Field>
                  )}
                  <Field>
                    <FieldLabel htmlFor="project-close">Expected close date</FieldLabel>
                    <Input id="project-close" type="date" value={d.close_date} onChange={(e) => set({ close_date: e.target.value })} />
                  </Field>
                </div>
              </>
            )}
          </FieldSet>

          <FieldSeparator />

          <FieldSet>
            <FieldLegend>Work at risk</FieldLegend>
            <Field orientation="horizontal">
              <Checkbox
                id="project-war"
                checked={d.war}
                onCheckedChange={(c) => set({ war: c === true, war_since: c === true ? d.war_since || TODAY() : d.war_since })}
              />
              <FieldLabel htmlFor="project-war" className="font-normal">
                Work at risk (WAR): delivering before the PO / SOW is in place
              </FieldLabel>
            </Field>
            {d.war && (
              <div className="grid gap-4 sm:grid-cols-2">
                <Field>
                  <FieldLabel htmlFor="project-war-since">WAR since</FieldLabel>
                  <Input id="project-war-since" type="date" value={d.war_since} onChange={(e) => set({ war_since: e.target.value })} />
                </Field>
                <Field data-invalid={!!errors.war_end}>
                  <FieldLabel htmlFor="project-war-end">WAR end *</FieldLabel>
                  <Input
                    id="project-war-end"
                    type="date"
                    value={d.war_end}
                    aria-invalid={!!errors.war_end}
                    onChange={(e) => set({ war_end: e.target.value })}
                  />
                  <FieldError>{errors.war_end}</FieldError>
                </Field>
              </div>
            )}
          </FieldSet>

          <FieldSeparator />

          <FieldSet>
            <FieldLegend>People</FieldLegend>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field data-invalid={!!errors.pm_id}>
                <FieldLabel htmlFor="project-pm">Project manager *</FieldLabel>
                <CreatablePicker
                  id="project-pm"
                  value={d.pm_id}
                  options={peopleOptions}
                  onChange={(v) => set({ pm_id: v })}
                  onCreate={addPerson}
                  placeholder="Choose a person"
                  noun="person"
                  invalid={!!errors.pm_id}
                />
                <FieldError>{errors.pm_id}</FieldError>
              </Field>
              <Field data-invalid={!!errors.sr_manager_id}>
                <FieldLabel htmlFor="project-sm">Sr. manager *</FieldLabel>
                <CreatablePicker
                  id="project-sm"
                  value={d.sr_manager_id}
                  options={peopleOptions}
                  onChange={(v) => set({ sr_manager_id: v })}
                  onCreate={addPerson}
                  placeholder="Choose a person"
                  noun="person"
                  invalid={!!errors.sr_manager_id}
                />
                <FieldError>{errors.sr_manager_id}</FieldError>
              </Field>
            </div>
          </FieldSet>

          <FieldSeparator />

          <FieldSet>
            <FieldLegend>Commercials</FieldLegend>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field>
                <FieldLabel id="project-type-label">Project type</FieldLabel>
                <ToggleGroup
                  type="single"
                  variant="outline"
                  aria-labelledby="project-type-label"
                  value={d.type}
                  onValueChange={(v) => v && set({ type: v as ProjectType })}
                >
                  {PROJECT_TYPES.map((t) => (
                    <ToggleGroupItem key={t} value={t}>
                      {t}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
              </Field>
              {d.type === 'Fixed fee' && (
                <Field>
                  <FieldLabel htmlFor="project-delivery">Delivery model</FieldLabel>
                  <Select value={d.delivery_model ?? ''} onValueChange={(v) => set({ delivery_model: v })}>
                    <SelectTrigger id="project-delivery" className="w-full">
                      <SelectValue placeholder="Choose India or Hybrid" />
                    </SelectTrigger>
                    <SelectContent>
                      {DELIVERY_MODELS.map((m) => (
                        <SelectItem key={m} value={m}>
                          {m}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              )}
              <Field data-invalid={!!errors.value}>
                <FieldLabel htmlFor="project-value">Contract / deal value (USD)</FieldLabel>
                <Input
                  id="project-value"
                  inputMode="decimal"
                  className="tabular-nums"
                  value={d.value}
                  aria-invalid={!!errors.value}
                  onChange={(e) => set({ value: e.target.value })}
                />
                <FieldError>{errors.value}</FieldError>
              </Field>
              <Field data-invalid={!!errors.resources}>
                <FieldLabel htmlFor="project-resources">Resources</FieldLabel>
                <Input
                  id="project-resources"
                  inputMode="numeric"
                  className="tabular-nums"
                  value={d.resources}
                  aria-invalid={!!errors.resources}
                  onChange={(e) => set({ resources: e.target.value })}
                />
                {fromRoles != null && <FieldDescription>From roles: {fromRoles} (reports use this while roles exist)</FieldDescription>}
                <FieldError>{errors.resources}</FieldError>
              </Field>
              <Field>
                <FieldLabel htmlFor="project-start">Start date</FieldLabel>
                <Input id="project-start" type="date" value={d.start_date} onChange={(e) => set({ start_date: e.target.value })} />
              </Field>
              <Field data-invalid={!!errors.end_date}>
                <FieldLabel htmlFor="project-end">End date</FieldLabel>
                <Input
                  id="project-end"
                  type="date"
                  value={d.end_date}
                  aria-invalid={!!errors.end_date}
                  onChange={(e) => set({ end_date: e.target.value })}
                />
                <FieldError>{errors.end_date}</FieldError>
              </Field>
            </div>
          </FieldSet>

          <FieldSeparator />

          <FieldSet>
            <FieldLegend>Pricing roles</FieldLegend>
            <FieldDescription>Monthly projections are calculated from the roles over the Finance billing calendar.</FieldDescription>
            <RolesEditor rows={rows} errors={errors} onChange={setRoles} defaultStart={d.start_date} defaultEnd={d.end_date} />
          </FieldSet>

          <FieldSet>
            <FieldLegend variant="label">Projection by billing period</FieldLegend>
            <FieldDescription>Edit any month to override the calculated value. Months with an actual are locked.</FieldDescription>
            <ProjectionPreview months={preview} fi={fi} onOverride={setOverride} />
            <Field orientation="horizontal">
              <Checkbox id="project-regen" checked={regen} onCheckedChange={(c) => setRegen(c === true)} />
              <FieldLabel htmlFor="project-regen" className="font-normal">
                Update monthly projections from roles and overrides (months with actuals stay unchanged)
              </FieldLabel>
            </Field>
          </FieldSet>

          <FieldSeparator />

          <FieldSet>
            <FieldLegend>Notes</FieldLegend>
            <Field>
              <FieldLabel htmlFor="project-notes" className="sr-only">
                Notes
              </FieldLabel>
              <Textarea id="project-notes" rows={4} value={d.notes} onChange={(e) => set({ notes: e.target.value })} />
            </Field>
          </FieldSet>
        </FieldGroup>
      </form>

      <SheetFooter className="flex-row items-center border-t">
        {project && (
          <Button type="button" variant="destructive" disabled={busy} onClick={() => void remove()}>
            Delete project
          </Button>
        )}
        <div className="flex-1" />
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" form="project-form" disabled={busy}>
          {busy && <Spinner />}
          {recordId ? 'Save changes' : presetPipeline ? 'Save opportunity' : 'Save project'}
        </Button>
      </SheetFooter>
      {dialog}
    </>
  )
}

function PlanTable({ plan, regen }: { plan: PlanChange[]; regen: boolean }) {
  if (!regen) return <p className="text-muted-foreground">Monthly projections are left unchanged.</p>
  if (!plan.length) return <p className="text-muted-foreground">No projection changes.</p>
  return (
    <div className="rounded-lg border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Month</TableHead>
            <TableHead className="text-right">Current</TableHead>
            <TableHead className="text-right">New</TableHead>
            <TableHead className="text-right">Change</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {plan.map((c) => {
            const diff = (c.newEffective ?? 0) - (c.oldEffective ?? 0)
            return (
              <TableRow key={c.month}>
                <TableCell>
                  <span className="flex items-center gap-2">
                    {monthLabel(c.month)}
                    {c.override != null && <Badge variant="secondary">manual</Badge>}
                  </span>
                </TableCell>
                <TableCell className="text-right tabular-nums">{c.oldEffective == null ? '–' : full(c.oldEffective)}</TableCell>
                <TableCell className="text-right font-medium tabular-nums">{c.newEffective == null ? 'cleared' : full(c.newEffective)}</TableCell>
                <TableCell className={cn('text-right tabular-nums', diff < 0 && 'text-destructive')}>
                  {diff > 0 ? '+' : ''}
                  {full(diff)}
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </div>
  )
}
