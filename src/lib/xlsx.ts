import { utils, writeFile } from 'xlsx'

export type SheetRows = (string | number | boolean | null | undefined)[][]

/** Write several sheets (first row = headers) to one .xlsx file and download it. */
export function downloadBook(fileName: string, sheets: [name: string, rows: SheetRows][]) {
  const wb = utils.book_new()
  for (const [name, rows] of sheets) {
    const ws = utils.aoa_to_sheet(rows)
    if (rows[0]) {
      ws['!cols'] = rows[0].map((h, i) => ({
        wch: Math.min(48, Math.max(10, String(h ?? '').length + 2, ...rows.slice(1, 60).map((r) => String(r[i] ?? '').length + 1))),
      }))
    }
    utils.book_append_sheet(wb, ws, name.slice(0, 31))
  }
  writeFile(wb, fileName)
}

/** Date stamp for file names: 2026-12-04. */
export const stamp = () => new Date().toISOString().slice(0, 10)
/** GP fraction -> percentage number for Excel (0.425 -> 42.5). */
export const pctCell = (v: number | null | undefined) => (v == null || Number.isNaN(v) ? '' : Math.round(v * 1000) / 10)