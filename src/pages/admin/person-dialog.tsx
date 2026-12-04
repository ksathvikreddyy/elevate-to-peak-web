import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldContent, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Spinner } from '@/components/ui/spinner'
import { Switch } from '@/components/ui/switch'
import { saveProfile } from '@/data/mutations'
import { APP_ROLES, type AppRole, type Profile } from '@/domain/types'
import { isEmail, roleLabel } from './admin'

/** Add (person null) or edit a person. */
export function PersonDialog({
  open,
  onOpenChange,
  person,
  people,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  person: Profile | null
  people: Profile[]
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <PersonForm person={person} people={people} onDone={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  )
}

function PersonForm({ person, people, onDone }: { person: Profile | null; people: Profile[]; onDone: () => void }) {
  const [name, setName] = useState(person?.name ?? '')
  const [email, setEmail] = useState(person?.email ?? '')
  const [role, setRole] = useState<AppRole>(person?.role ?? 'viewer')
  const [active, setActive] = useState(person?.active ?? true)
  const [submitted, setSubmitted] = useState(false)
  const [saving, setSaving] = useState(false)

  const n = name.trim()
  const m = email.trim().toLowerCase()
  const nameError = n ? null : 'Enter the name.'
  const emailError = !m
    ? null
    : !isEmail(m)
      ? 'Enter a valid email address.'
      : people.some((p) => p.id !== person?.id && p.email?.toLowerCase() === m)
        ? 'Another person already has this email.'
        : null

  async function submit(e: FormEvent) {
    e.preventDefault()
    setSubmitted(true)
    if (nameError || emailError) return
    setSaving(true)
    try {
      await saveProfile(person?.id ?? null, { name: n, email: m || null, role, active })
      toast.success(person ? 'Person saved.' : 'Person added.')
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
        <DialogTitle>{person ? 'Edit person' : 'Add person'}</DialogTitle>
        <DialogDescription>People can be picked as PM or Sr. manager on projects.</DialogDescription>
      </DialogHeader>
      <FieldGroup>
        <Field data-invalid={submitted && !!nameError}>
          <FieldLabel htmlFor="person-name">Name *</FieldLabel>
          <Input id="person-name" value={name} autoFocus aria-invalid={submitted && !!nameError} onChange={(e) => setName(e.target.value)} />
          {submitted && <FieldError>{nameError}</FieldError>}
        </Field>
        <Field data-invalid={submitted && !!emailError}>
          <FieldLabel htmlFor="person-email">Email</FieldLabel>
          <Input
            id="person-email"
            type="email"
            value={email}
            placeholder="name@company.com"
            aria-invalid={submitted && !!emailError}
            onChange={(e) => setEmail(e.target.value)}
          />
          <FieldDescription>When this person registers with this email, their account is linked to this profile.</FieldDescription>
          {submitted && <FieldError>{emailError}</FieldError>}
        </Field>
        <Field>
          <FieldLabel htmlFor="person-role">Role</FieldLabel>
          <Select value={role} onValueChange={(v) => setRole(v as AppRole)}>
            <SelectTrigger id="person-role" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {APP_ROLES.map((r) => (
                <SelectItem key={r} value={r}>
                  {roleLabel(r)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <FieldDescription>Roles are recorded but not enforced yet.</FieldDescription>
        </Field>
        <Field orientation="horizontal">
          <FieldContent>
            <FieldLabel htmlFor="person-active">Active</FieldLabel>
            <FieldDescription>Turn off for people who have left. They stay on their existing projects.</FieldDescription>
          </FieldContent>
          <Switch id="person-active" checked={active} onCheckedChange={setActive} />
        </Field>
      </FieldGroup>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={saving}>
          {saving && <Spinner />}
          {person ? 'Save' : 'Add person'}
        </Button>
      </DialogFooter>
    </form>
  )
}
