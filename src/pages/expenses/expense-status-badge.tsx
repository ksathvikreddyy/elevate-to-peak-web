import { Badge } from '@/components/ui/badge'
import { expenseStatusLabel } from '@/domain/types'

const VARIANT = {
  todo: 'outline',
  overdue: 'destructive',
  invoiced: 'secondary',
  tableau: 'secondary',
  realized: 'default',
} as const

export function ExpenseStatusBadge({ status }: { status: string | null | undefined }) {
  const variant = status && status in VARIANT ? VARIANT[status as keyof typeof VARIANT] : 'outline'
  return <Badge variant={variant}>{expenseStatusLabel(status)}</Badge>
}
