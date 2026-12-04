import type { ReactNode } from 'react'

import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { cn } from '@/lib/utils'

/** Key figure card. tone="negative" colours the value with the destructive colour; onClick makes it a filter button. */
export function KpiCard({
  label,
  value,
  sub,
  tone,
  highlight,
  active,
  onClick,
}: {
  label: ReactNode
  value: ReactNode
  sub?: ReactNode
  tone?: 'negative'
  highlight?: boolean
  active?: boolean
  onClick?: () => void
}) {
  return (
    <Card
      size="sm"
      onClick={onClick}
      className={cn(
        highlight && 'bg-primary text-primary-foreground ring-primary',
        onClick && 'cursor-pointer transition-colors hover:bg-accent/60',
        active && 'ring-2 ring-ring',
      )}
    >
      <CardHeader>
        <CardDescription className={cn(highlight && 'text-primary-foreground/70')}>{label}</CardDescription>
        <CardTitle className={cn('text-2xl tabular-nums', tone === 'negative' && 'text-destructive')}>{value}</CardTitle>
        {sub && <div className={cn('text-xs text-muted-foreground', highlight && 'text-primary-foreground/70')}>{sub}</div>}
      </CardHeader>
    </Card>
  )
}

/** Responsive row of KPI cards. */
export function KpiGrid({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5', className)}>{children}</div>
}