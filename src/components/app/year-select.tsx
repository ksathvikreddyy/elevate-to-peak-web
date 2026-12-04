import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

export function YearSelect({ value, years, onChange }: { value: number; years: number[]; onChange: (year: number) => void }) {
  const list = years.includes(value) ? years : [...years, value].sort((a, b) => a - b)
  return (
    <Select value={String(value)} onValueChange={(v) => onChange(Number(v))}>
      <SelectTrigger className="w-28" aria-label="Year">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {list.map((y) => (
          <SelectItem key={y} value={String(y)}>
            FY {y}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}