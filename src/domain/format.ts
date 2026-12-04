/** Formatting and date helpers. Dates are ISO strings (YYYY-MM-DD); months are first-of-month dates. */
export const MO = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export const MONTH_INDEXES = MO.map((_, i) => i)

export const sum = (a: (number | null | undefined)[]) => a.reduce<number>((t, v) => t + (Number(v) || 0), 0)
export const TODAY = () => new Date().toISOString().slice(0, 10)
export const CURRENT_YEAR = () => new Date().getFullYear()

/** Parse 'YYYY-MM-DD' as a UTC date. */
export const pd = (s: string) => {
  const [y, m, d] = s.slice(0, 10).split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d))
}
export const iso = (d: Date) => d.toISOString().slice(0, 10)
export const daysBetween = (a: string, b: string) => Math.round((pd(b).getTime() - pd(a).getTime()) / 864e5)
export const addDays = (s: string, n: number) => iso(new Date(pd(s).getTime() + n * 864e5))

/** First day of month i (0-based) of year y, e.g. monthIso(2026, 2) = '2026-03-01'. */
export const monthIso = (y: number, i: number) => `${y}-${String(i + 1).padStart(2, '0')}-01`
export const monthIndex = (month: string) => Number(month.slice(5, 7)) - 1
export const yearOf = (month: string) => Number(month.slice(0, 4))
/** 'YYYY-MM' (from <input type="month">) <-> first-of-month date. */
export const toMonthInput = (month?: string | null) => (month ? month.slice(0, 7) : '')
export const fromMonthInput = (v: string) => (v ? `${v}-01` : null)
export const monthLabel = (month?: string | null) => (month ? `${MO[monthIndex(month)]} ${yearOf(month)}` : '')

/** Compact money: $1.25M, $250K, $12.5K, $900. */
export function money(v: number | null | undefined): string {
  if (v == null || Number.isNaN(v)) return '–'
  const n = Number(v)
  const a = Math.abs(n)
  const s = n < 0 ? '-' : ''
  if (a >= 1e6) return `${s}$${(a / 1e6).toFixed(2)}M`
  if (a >= 1e3) return `${s}$${(a / 1e3).toFixed(a >= 1e5 ? 0 : 1).replace(/\.0$/, '')}K`
  return `${s}$${Math.round(a)}`
}
/** Whole number with thousands separators. */
export const full = (v: number | null | undefined) => Math.round(Number(v || 0)).toLocaleString('en-US')
/** Axis labels: 1.2M, 250K. */
export const kfmt = (v: number) => {
  const a = Math.abs(v)
  return (v < 0 ? '-' : '') + (a >= 1e6 ? (a / 1e6).toFixed(1) + 'M' : a >= 1e3 ? Math.round(a / 1e3) + 'K' : String(Math.round(a)))
}
/** a as a percentage of b: '42.0%'. */
export const pct = (a: number, b: number) => (b ? `${((a / b) * 100).toFixed(1)}%` : '–')
/** Fraction as a percentage: 0.425 -> '42.5%'. */
export const pct1 = (v: number | null | undefined) =>
  v == null || Number.isNaN(v) ? '–' : `${(v * 100).toFixed(v >= 1 ? 0 : 1).replace(/\.0$/, '')}%`

export function fmtDate(s?: string | null) {
  if (!s) return ''
  const d = pd(s)
  return `${String(d.getUTCDate()).padStart(2, '0')} ${MO[d.getUTCMonth()]} ${d.getUTCFullYear()}`
}
export const dshort = (s?: string | null) => {
  if (!s) return ''
  const d = pd(s)
  return `${d.getUTCDate()} ${MO[d.getUTCMonth()]}`
}

/** Parse a number from user input ("$1,234.50", "45%", "(1,200)"). Empty -> null. */
export function num(v: unknown): number | null {
  if (v == null || v === '') return null
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  let t = String(v).trim().replace(/[$,\s]/g, '')
  if (!t) return null
  const neg = /^\(.*\)$/.test(t)
  t = t.replace(/[()]/g, '').replace(/%$/, '')
  const n = Number.parseFloat(t)
  return Number.isNaN(n) ? null : neg ? -n : n
}

export const includesText = (q: string, ...values: (string | number | null | undefined)[]) =>
  !q || values.some((v) => String(v ?? '').toLowerCase().includes(q.toLowerCase()))

export const uniqueSorted = (values: (string | null | undefined)[]) =>
  [...new Set(values.filter((v): v is string => !!v))].sort((a, b) => a.localeCompare(b))
