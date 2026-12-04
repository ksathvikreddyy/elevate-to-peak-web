import { useState } from 'react'
import { ChevronsUpDownIcon, PlusIcon } from 'lucide-react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Spinner } from '@/components/ui/spinner'
import { cn } from '@/lib/utils'

export interface PickerOption {
  value: string
  label: string
  hint?: string
}

const matches = (_value: string, search: string, keywords?: string[]) =>
  (keywords ?? []).join(' ').toLowerCase().includes(search.trim().toLowerCase()) ? 1 : 0

/**
 * Searchable picker that also adds a new entry from the typed text (e.g. a new customer or person).
 * Built from Popover + Command so it works inside the project Sheet (a modal Radix dialog).
 */
export function CreatablePicker({
  id,
  value,
  options,
  onChange,
  onCreate,
  placeholder,
  noun,
  invalid,
}: {
  id?: string
  value: string | null
  options: PickerOption[]
  onChange: (value: string) => void
  /** Creates the entry and returns its id. Throws with a friendly message on failure. */
  onCreate: (name: string) => Promise<string>
  placeholder: string
  /** 'customer', 'person' … used in the search placeholder and the add item. */
  noun: string
  invalid?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState(false)
  const selected = options.find((o) => o.value === value)
  const q = query.trim().replace(/\s+/g, ' ')
  const exists = options.some((o) => o.label.toLowerCase() === q.toLowerCase())

  const pick = (v: string) => {
    onChange(v)
    setOpen(false)
    setQuery('')
  }
  const create = async () => {
    if (!q || busy) return
    setBusy(true)
    try {
      pick(await onCreate(q))
      toast.success(`Added ${noun} ${q}`)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Popover open={open} onOpenChange={setOpen} modal>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          aria-invalid={invalid || undefined}
          className="w-full justify-between font-normal"
        >
          <span className={cn('truncate', !selected && 'text-muted-foreground')}>{selected?.label ?? placeholder}</span>
          <ChevronsUpDownIcon className="text-muted-foreground" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-(--radix-popover-trigger-width) min-w-64 p-0" align="start">
        <Command filter={matches}>
          <CommandInput placeholder={`Search or type a new ${noun}…`} value={query} onValueChange={setQuery} />
          <CommandList>
            <CommandEmpty>{q ? `No ${noun} matches.` : `No ${noun}s yet. Type a name to add one.`}</CommandEmpty>
            {options.length > 0 && (
              <CommandGroup>
                {options.map((o) => (
                  <CommandItem key={o.value} value={o.value} keywords={[o.label, o.hint ?? '']} data-checked={o.value === value} onSelect={() => pick(o.value)}>
                    <span className="truncate">{o.label}</span>
                    {o.hint && <span className="ml-auto truncate text-xs text-muted-foreground">{o.hint}</span>}
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
            {q && !exists && (
              <CommandGroup forceMount>
                <CommandItem value={`__add__${q}`} forceMount disabled={busy} onSelect={create}>
                  {busy ? <Spinner /> : <PlusIcon />}
                  Add {noun} “{q}”
                </CommandItem>
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}
