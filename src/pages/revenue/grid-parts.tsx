import { useState, type ReactNode } from 'react'

import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { cn } from '@/lib/utils'

/**
 * Right-aligned number cell. Keeps the typed text while focused and calls onCommit on blur / Enter when it changed.
 * Escape restores the shown value.
 */
export function CellInput({
  value,
  onCommit,
  staged,
  label,
  placeholder,
  className,
}: {
  value: string
  onCommit: (text: string) => void
  staged?: boolean
  label: string
  placeholder?: string
  className?: string
}) {
  const [text, setText] = useState(value)
  const [shown, setShown] = useState(value)
  if (value !== shown) {
    setShown(value)
    setText(value)
  }
  const commit = () => {
    if (text.trim() === value) return
    const t = text
    setText(value)
    onCommit(t)
  }
  return (
    <Input
      value={text}
      inputMode="decimal"
      aria-label={label}
      placeholder={placeholder}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur()
        if (e.key === 'Escape') setText(value)
      }}
      className={cn('h-7 px-1.5 text-right tabular-nums md:text-xs', staged && 'bg-accent ring-2 ring-ring/60', className)}
    />
  )
}

/** Sticky bar with the number of staged edits, Discard and Review & save. */
export function PendingBar({
  children,
  onDiscard,
  onSave,
  saving,
}: {
  children: ReactNode
  onDiscard: () => void
  onSave: () => void
  saving?: boolean
}) {
  return (
    <Card size="sm" className="sticky bottom-4 z-30 shadow-lg">
      <CardContent className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1 text-sm">{children}</div>
        <Button variant="outline" onClick={onDiscard} disabled={saving}>
          Discard
        </Button>
        <Button onClick={onSave} disabled={saving}>
          {saving && <Spinner />}
          Review &amp; save
        </Button>
      </CardContent>
    </Card>
  )
}
