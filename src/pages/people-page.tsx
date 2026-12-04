import { useMemo, useState } from 'react'
import { DownloadIcon, PencilIcon, PlusIcon, Trash2Icon } from 'lucide-react'
import { toast } from 'sonner'

import { useConfirm } from '@/components/app/confirm-dialog'
import { FilterSelect } from '@/components/app/filter-select'
import { KpiCard, KpiGrid } from '@/components/app/kpi-card'
import { PageHeader } from '@/components/app/page-header'
import { PageError, PageLoading } from '@/components/app/page-state'
import { SearchInput } from '@/components/app/search-input'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { deleteProfile, saveProfile } from '@/data/mutations'
import { useProfiles, useProjects } from '@/data/queries'
import { includesText } from '@/domain/format'
import { APP_ROLES, type Profile } from '@/domain/types'
import { downloadBook, stamp } from '@/lib/xlsx'
import { looksLikeSeveralPeople, projectsByPerson, roleLabel } from '@/pages/admin/admin'
import { PersonDialog } from '@/pages/admin/person-dialog'

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

export function PeoplePage() {
  const profiles = useProfiles()
  const projects = useProjects()
  const [q, setQ] = useState('')
  const [role, setRole] = useState('')
  const [busy, setBusy] = useState<Set<string>>(new Set())
  const [dialog, setDialog] = useState<{ open: boolean; person: Profile | null }>({ open: false, person: null })
  const { confirm, dialog: confirmDialog } = useConfirm()

  const people = useMemo(() => profiles.data ?? [], [profiles.data])
  const use = useMemo(() => projectsByPerson(projects.data ?? []), [projects.data])

  if (profiles.isLoading || projects.isLoading) return <PageLoading />
  if (profiles.error || projects.error) return <PageError error={profiles.error ?? projects.error} />

  const usage = (p: Profile) => use.get(p.id) ?? { pm: 0, sr: 0, any: 0 }
  const rows = people.filter((p) => (!role || p.role === role) && includesText(q, p.name, p.email))
  const several = people.filter((p) => looksLikeSeveralPeople(p.name)).length

  async function toggleActive(p: Profile) {
    setBusy((s) => new Set(s).add(p.id))
    try {
      await saveProfile(p.id, { name: p.name, email: p.email, active: !p.active })
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy((s) => {
        const n = new Set(s)
        n.delete(p.id)
        return n
      })
    }
  }

  async function remove(p: Profile) {
    const n = usage(p).any
    const ok = await confirm({
      title: `Delete ${p.name}?`,
      description: n
        ? `They will be removed as PM / Sr. manager on ${plural(n, 'project')}. The projects stay, without that person. This cannot be undone.`
        : 'This cannot be undone.',
      confirmLabel: 'Delete',
      destructive: true,
    })
    if (!ok) return
    try {
      await deleteProfile(p.id)
      toast.success(`${p.name} deleted.`)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e))
    }
  }

  function download() {
    downloadBook(`people-${stamp()}.xlsx`, [
      [
        'People',
        [
          ['Name', 'Email', 'Role', 'Signed up', 'Active', 'PM of projects', 'Sr. manager of projects'],
          ...people.map((p) => [p.name, p.email ?? '', roleLabel(p.role), p.auth_user_id ? 'Yes' : 'No', p.active ? 'Yes' : 'No', usage(p).pm, usage(p).sr]),
        ],
      ],
    ])
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="People"
        description="People who use the app or run projects (PM / Sr. manager). Anyone who registers is added automatically."
        actions={
          <>
            <Button variant="outline" onClick={download}>
              <DownloadIcon data-icon="inline-start" />
              Download Excel
            </Button>
            <Button onClick={() => setDialog({ open: true, person: null })}>
              <PlusIcon data-icon="inline-start" />
              Add person
            </Button>
          </>
        }
      />
      <KpiGrid className="lg:grid-cols-4 xl:grid-cols-4">
        <KpiCard
          label="People"
          value={people.length}
          sub={several ? `${several} may be several people` : `${people.filter((p) => p.active).length} active`}
        />
        <KpiCard label="Signed up" value={people.filter((p) => p.auth_user_id).length} sub="Have a login account" />
        <KpiCard label="PMs" value={people.filter((p) => usage(p).pm).length} sub="PM on at least one project" />
        <KpiCard label="Sr. managers" value={people.filter((p) => usage(p).sr).length} sub="Sr. manager on at least one project" />
      </KpiGrid>
      <div className="flex flex-wrap items-center gap-2">
        <SearchInput value={q} onChange={setQ} placeholder="Search name or email" />
        <FilterSelect value={role} onChange={setRole} allLabel="All roles" label="Role" options={APP_ROLES.map((r) => [r, roleLabel(r)])} />
      </div>
      <div className="rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Role</TableHead>
              <TableHead>Account</TableHead>
              <TableHead className="text-right">PM of</TableHead>
              <TableHead className="text-right">Sr. manager of</TableHead>
              <TableHead>Active</TableHead>
              <TableHead className="w-24">
                <span className="sr-only">Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((p) => {
              const u = usage(p)
              return (
                <TableRow key={p.id} className={p.active ? undefined : 'text-muted-foreground'}>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <span className="font-medium">{p.name}</span>
                      {looksLikeSeveralPeople(p.name) && (
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Badge variant="outline" className="border-destructive text-destructive" tabIndex={0}>
                              Several people?
                            </Badge>
                          </TooltipTrigger>
                          <TooltipContent>Split into separate people and reassign their projects</TooltipContent>
                        </Tooltip>
                      )}
                    </div>
                    {p.email && <div className="text-xs text-muted-foreground">{p.email}</div>}
                  </TableCell>
                  <TableCell>
                    <Badge variant="secondary">{roleLabel(p.role)}</Badge>
                  </TableCell>
                  <TableCell>
                    {p.auth_user_id ? <Badge>Signed up</Badge> : <Badge variant="outline">Not registered</Badge>}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{plural(u.pm, 'project')}</TableCell>
                  <TableCell className="text-right tabular-nums">{plural(u.sr, 'project')}</TableCell>
                  <TableCell>
                    <Switch
                      checked={p.active}
                      disabled={busy.has(p.id)}
                      aria-label={`${p.name} active`}
                      onCheckedChange={() => toggleActive(p)}
                    />
                  </TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-1">
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Edit ${p.name}`}
                        onClick={() => setDialog({ open: true, person: p })}
                      >
                        <PencilIcon />
                      </Button>
                      <Button variant="ghost" size="icon-sm" aria-label={`Delete ${p.name}`} onClick={() => remove(p)}>
                        <Trash2Icon />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              )
            })}
            {!rows.length && (
              <TableRow>
                <TableCell colSpan={7} className="h-24 text-center text-muted-foreground">
                  {people.length ? 'No people match the filters.' : 'No people yet. Add the first one.'}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
      <PersonDialog
        open={dialog.open}
        onOpenChange={(open) => setDialog((d) => ({ ...d, open }))}
        person={dialog.person}
        people={people}
      />
      {confirmDialog}
    </div>
  )
}
