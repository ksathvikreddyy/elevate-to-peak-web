import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

const ALL = '__all__'

/** Filter dropdown with an "All …" choice. value '' means no filter. options: values or [value, label] pairs. */
export function FilterSelect({
  value,
  onChange,
  allLabel,
  options,
  label,
  className,
}: {
  value: string
  onChange: (value: string) => void
  allLabel: string
  options: (string | [string, string])[]
  label?: string
  className?: string
}) {
  return (
    <Select value={value || ALL} onValueChange={(v) => onChange(v === ALL ? '' : v)}>
      <SelectTrigger className={className ?? 'w-44'} aria-label={label ?? allLabel}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>{allLabel}</SelectItem>
        {options.map((o) => {
          const [v, l] = Array.isArray(o) ? o : [o, o]
          return (
            <SelectItem key={v} value={v}>
              {l}
            </SelectItem>
          )
        })}
      </SelectContent>
    </Select>
  )
}