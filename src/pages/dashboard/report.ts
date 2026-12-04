import type PptxGenJS from 'pptxgenjs'

import { closedMonths, type FiscalIndex } from '@/domain/calendar'
import { warList } from '@/domain/delivery'
import { MO, fmtDate, money, pct, pct1, sum } from '@/domain/format'
import { accountOf, compute, gpWeighted, groupDim, targetOf, type RevenueIndex } from '@/domain/revenue'
import type { Project, ProjectRole, RevenueTarget } from '@/domain/types'
import { bestMonth, closedIndexes, newWins, pipelineRows, stageSummary, vsLastYear } from './metrics'

/**
 * "Generate report": management-review PowerPoint in the Actalent / AMPed format
 * (cover, agenda, KPI + highlight slides, native editable charts, thank-you slide).
 * Always covers the whole practice; the dashboard filters are ignored.
 */
export interface ReportSections {
  customers: boolean
  wins: boolean
  pipeline: boolean
  risks: boolean
}

export interface ReportInput {
  projects: Project[]
  idx: RevenueIndex
  fi: FiscalIndex
  targets: RevenueTarget[]
  roles: Map<string, ProjectRole[]>
  year: number
  title: string
  subtitle: string
  sections: ReportSections
}

type Slide = PptxGenJS.Slide
type Cell = string | { text: string; options: PptxGenJS.TableCellProps }
interface Img {
  d: string
  w: number
  h: number
}

// Actalent palette (PowerPoint needs literal hex colours)
const PC = {
  navy: '021A32',
  green: 'C0D330',
  steel: '4D86A0',
  tom: 'E64C38',
  grey: '5B6771',
  light: 'F4F6F8',
  line: 'D5DDE3',
  dkgreen: '5E7012',
  amber: 'B87300',
  paleSteel: '9FC3D3',
}

export async function buildReport(input: ReportInput): Promise<Blob> {
  const [{ default: PptxGen }, { default: images }] = await Promise.all([import('pptxgenjs'), import('./ppt-images.json')])
  const I: Record<'bg' | 'logoW' | 'ampW' | 'ampD' | 'foot', Img> = images
  const { projects, idx, roles, sections: opt } = input
  const y = input.year
  const closed = closedMonths(input.fi, y)
  const D = compute(projects, idx, closed, targetOf(input.targets, y), y)
  const lc = D.closed.lastIndexOf(true)
  const asOf = lc >= 0 ? `${MO[lc]} ${y}` : 'no actuals yet'
  const fm = (v: number | null | undefined) => money(v || 0)
  const today = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
  const gp = gpWeighted(idx, D.list, y, closedIndexes(D.closed))
  const gap = D.gap ?? 0

  const pres = new PptxGen()
  pres.layout = 'LAYOUT_16x9'
  pres.author = 'SAS India – Elevate to PEAK'
  pres.company = 'Actalent'
  pres.title = input.title
  pres.theme = { headFontFace: 'Arial', bodyFontFace: 'Arial' }

  const agenda: string[] = []
  let pageNo = 1
  const base: PptxGenJS.IChartOpts = {
    catAxisLabelColor: PC.grey,
    valAxisLabelColor: PC.grey,
    catAxisLabelFontSize: 9,
    valAxisLabelFontSize: 9,
    valGridLine: { color: 'E6EBEF', size: 0.5 },
    catGridLine: { style: 'none' },
    legendFontSize: 9,
    legendColor: PC.grey,
    valAxisLabelFormatCode: '$#,##0,"K"',
    dataLabelFontSize: 8,
  }
  const content = (title: string, sub?: string) => {
    const s = pres.addSlide()
    s.background = { color: 'FFFFFF' }
    pageNo++
    s.addText(title, { x: 0.35, y: 0.18, w: 7.9, h: 0.5, fontSize: 22, bold: true, color: PC.navy, margin: 0 })
    if (sub) s.addText(sub, { x: 0.35, y: 0.66, w: 7.9, h: 0.28, fontSize: 11, color: PC.grey, margin: 0 })
    s.addShape(pres.ShapeType.rect, { x: 0.35, y: sub ? 0.98 : 0.72, w: 0.55, h: 0.05, fill: { color: PC.green }, line: { color: PC.green } })
    s.addImage({ data: I.ampD.d, x: 8.55, y: 0.14, w: 1.15, h: (1.15 * I.ampD.h) / I.ampD.w })
    s.addImage({ data: I.foot.d, x: 0.3, y: 5.12, w: 1.45, h: (1.45 * I.foot.h) / I.foot.w })
    s.addText(String(pageNo), { x: 9.2, y: 5.2, w: 0.5, h: 0.3, fontSize: 9, color: '8794A0', align: 'right', margin: 0 })
    return s
  }
  const kpi = (s: Slide, x: number, yy: number, w: number, h: number, label: string, val: string, sub?: string, col?: string | null, dark?: boolean) => {
    s.addShape(pres.ShapeType.roundRect, {
      x,
      y: yy,
      w,
      h,
      rectRadius: 0.08,
      fill: { color: dark ? PC.navy : 'FFFFFF' },
      line: { color: dark ? PC.navy : PC.line, width: 0.75 },
    })
    s.addText(label, { x: x + 0.14, y: yy + 0.1, w: w - 0.28, h: 0.25, fontSize: 9.5, color: dark ? 'B8C7D4' : PC.grey, margin: 0 })
    s.addText(val, { x: x + 0.14, y: yy + 0.34, w: w - 0.28, h: 0.45, fontSize: 21, bold: true, color: col || (dark ? PC.green : PC.navy), margin: 0 })
    if (sub) s.addText(sub, { x: x + 0.14, y: yy + h - 0.36, w: w - 0.28, h: 0.28, fontSize: 8.5, color: dark ? 'B8C7D4' : PC.grey, margin: 0 })
  }
  const hl = (s: Slide, x: number, yy: number, w: number, h: number, items: string[], title = 'Highlights') => {
    s.addShape(pres.ShapeType.roundRect, { x, y: yy, w, h, rectRadius: 0.06, fill: { color: PC.light }, line: { color: PC.light } })
    s.addShape(pres.ShapeType.rect, { x, y: yy, w: 0.07, h, fill: { color: PC.green }, line: { color: PC.green } })
    s.addText(title, { x: x + 0.22, y: yy + 0.1, w: w - 0.35, h: 0.3, fontSize: 12, bold: true, color: PC.navy, margin: 0 })
    s.addText(
      items.map((t, i) => ({ text: t, options: { bullet: true, breakLine: i < items.length - 1, paraSpaceAfter: 6 } })),
      { x: x + 0.22, y: yy + 0.45, w: w - 0.38, h: h - 0.55, fontSize: 10.5, color: '33414D', valign: 'top', margin: 0 },
    )
  }
  const tbl = (s: Slide, head: string[], rows: Cell[][], o: { x: number; y: number; w: number; colW: number[] }) => {
    const fill = (ri: number) => ({ color: ri % 2 ? 'F7F9FA' : 'FFFFFF' })
    s.addTable(
      [
        head.map((t) => ({ text: t, options: { bold: true, color: 'FFFFFF', fill: { color: PC.navy }, fontSize: 9 } })),
        ...rows.map((r, ri) =>
          r.map((c) =>
            typeof c === 'string'
              ? { text: c, options: { fontSize: 9, fill: fill(ri) } }
              : { text: c.text, options: { fontSize: 9, fill: fill(ri), ...c.options } },
          ),
        ),
      ],
      { x: o.x, y: o.y, w: o.w, colW: o.colW, border: { type: 'solid', color: 'E1E6EA', pt: 0.5 }, color: '33414D', margin: 0.05, rowH: 0.27, valign: 'middle', fontFace: 'Arial' },
    )
  }
  const right = (text: string): Cell => ({ text, options: { align: 'right' } })
  const empty = (s: Slide, msg: string) => s.addText(msg, { x: 1, y: 2.3, w: 8, h: 0.8, fontSize: 14, color: PC.grey, align: 'center' })

  // Cover
  {
    const s = pres.addSlide()
    s.background = { data: I.bg.d }
    s.addImage({ data: I.logoW.d, x: 0.55, y: 0.62, w: 1.9, h: (1.9 * I.logoW.h) / I.logoW.w })
    s.addText(input.title, { x: 0.55, y: 1.55, w: 8, h: 0.7, fontSize: 30, bold: true, color: 'FFFFFF', margin: 0 })
    s.addText(`${input.subtitle} · FY${y}`, { x: 0.55, y: 2.3, w: 8, h: 0.4, fontSize: 16, color: PC.green, margin: 0 })
    s.addText(
      [
        { text: 'Elevate to ', options: { color: 'FFFFFF' } },
        { text: 'PEAK', options: { color: PC.green, bold: true } },
        { text: '  ·  Plan · Execute · Achieve · Keep growing', options: { color: 'B8C7D4' } },
      ],
      { x: 0.55, y: 2.8, w: 8, h: 0.3, fontSize: 11, margin: 0 },
    )
    s.addShape(pres.ShapeType.line, { x: 0.55, y: 3.55, w: 2.4, h: 0, line: { color: PC.green, width: 1.25 } })
    s.addText(`${today}  ·  Actuals through ${asOf}`, { x: 0.55, y: 3.65, w: 6, h: 0.3, fontSize: 11, color: PC.green, margin: 0 })
    s.addImage({ data: I.ampW.d, x: 8.4, y: 4.72, w: 1.3, h: (1.3 * I.ampW.h) / I.ampW.w })
  }
  // Agenda: filled in at the end, once the sections are known
  const ag = pres.addSlide()
  pageNo++

  // Revenue status
  agenda.push('Revenue status')
  {
    const s = content('Revenue status at a glance', `FY${y} · SAS India practice · actuals through ${asOf}`)
    const yoy = vsLastYear(D)
    const vsLy = yoy == null ? '–' : `${yoy >= 0 ? '+' : ''}${yoy.toFixed(1)}%`
    const cards: [string, string, string, string | null, boolean?][] = [
      ['FY target', D.t ? fm(D.t) : 'Not set', D.t ? `${fm(D.t / 12)} per month` : '', null, true],
      ['Actual to date', fm(D.act), D.t ? `${pct(D.act, D.t)} of target` : '', null],
      ['Forecast', fm(D.fc), D.t ? `${pct(D.fc, D.t)} of target` : '', null],
      [
        'Gap to target',
        D.gap == null ? '–' : D.gap > 0 ? fm(D.gap) : '+' + fm(-D.gap),
        D.gap == null ? '' : D.gap > 0 ? 'short of target' : 'ahead of target',
        gap > 0 ? PC.tom : PC.dkgreen,
      ],
      ['Needed / month', D.need != null ? fm(D.need) : '–', `vs ${fm(D.avgRem)} projected`, (D.need || 0) > D.avgRem ? PC.tom : PC.dkgreen],
      [gp != null ? 'GP% YTD' : 'Vs last year', gp != null ? pct1(gp) : vsLy, gp != null ? 'weighted by revenue' : `same months ${y - 1}`, null],
    ]
    cards.forEach((c, i) => kpi(s, 0.35 + i * 1.57, 1.2, 1.47, 1.15, c[0], c[1], c[2], c[3], c[4]))
    const best = bestMonth(D)
    const items = [
      `Actual revenue of ${fm(D.act)} through ${asOf}${D.t ? `, ${pct(D.act, D.t)} of the ${fm(D.t)} target` : ''}${
        yoy != null ? `, ${yoy >= 0 ? 'up' : 'down'} ${Math.abs(yoy).toFixed(1)}% on the same months last year` : ''
      }.`,
      `Forecast for the year is ${fm(D.fc)}${D.t ? ` (${pct(D.fc, D.t)} of target)` : ''}: actuals plus ${fm(D.rem)} still projected for ${D.open} months.`,
      gap > 0 ? `Gap of ${fm(gap)}: the remaining months need ${fm(D.need)} each against ${fm(D.avgRem)} currently projected.` : 'On track to exceed the target.',
      best >= 0 ? `Best month ${MO[best]} at ${fm(D.A[best])}.` : 'No months closed yet.',
    ]
    if (gp != null) items.push(`Gross profit ${pct1(gp)} year to date, weighted by revenue.`)
    hl(s, 0.35, 2.55, 9.3, 2.45, items)
    s.addNotes(items.join('\n'))
  }
  {
    const s = content('Monthly revenue: projected vs actual', `FY${y} · bars = projected and actual, line = monthly target`)
    const ch: PptxGenJS.IChartMulti[] = [
      {
        type: pres.ChartType.bar,
        data: [
          { name: 'Projected', labels: MO, values: D.P.map(Math.round) },
          { name: 'Actual', labels: MO, values: D.A.map((v, i) => (D.closed[i] ? Math.round(v) : 0)) },
        ],
        options: { barGrouping: 'clustered', chartColors: [PC.paleSteel, PC.navy] },
      },
    ]
    if (D.t) {
      ch.push({
        type: pres.ChartType.line,
        data: [{ name: 'Monthly target', labels: MO, values: MO.map(() => Math.round(D.t / 12)) }],
        options: { chartColors: [PC.green], lineSize: 2, lineDataSymbol: 'none' },
      })
    }
    // Multi-type charts read their options from the 2nd argument when it is set (`data || opt`), so leave it empty
    s.addChart(ch, undefined as never, { x: 0.3, y: 1.15, w: 6.35, h: 3.85, ...base, showLegend: true, legendPos: 'b' })
    const cl = closedIndexes(D.closed)
    hl(
      s,
      6.85,
      1.2,
      2.8,
      3.8,
      [
        `Run-rate ${fm(cl.length ? D.act / cl.length : 0)} per month.`,
        D.open ? `Remaining ${D.open} months projected at ${fm(D.avgRem)} on average.` : '',
        D.need ? `Needed: ${fm(D.need)} per month to land the target.` : '',
      ].filter(Boolean),
      'What it shows',
    )
  }
  {
    const s = content('Path to target', 'Cumulative actual and forecast against the straight-line target')
    let a = 0
    let f = 0
    const ca: (number | null)[] = []
    const cf: number[] = []
    const ct: number[] = []
    MO.forEach((_, i) => {
      if (D.closed[i]) a += D.A[i]
      f += D.F[i]
      ca.push(D.closed[i] ? Math.round(a) : null)
      cf.push(Math.round(f))
      ct.push(Math.round((D.t / 12) * (i + 1)))
    })
    const data: PptxGenJS.OptsChartData[] = [
      // null leaves a gap in the line after the last closed month
      { name: 'Actual (cumulative)', labels: MO, values: ca as number[] },
      { name: 'Forecast (cumulative)', labels: MO, values: cf },
    ]
    if (D.t) data.push({ name: 'Target path', labels: MO, values: ct })
    s.addChart(pres.ChartType.line, data, {
      x: 0.3,
      y: 1.15,
      w: 6.35,
      h: 3.85,
      ...base,
      valAxisLabelFormatCode: '$#,##0.0,,"M"',
      chartColors: [PC.navy, PC.steel, PC.green],
      lineSize: 2.5,
      showLegend: true,
      legendPos: 'b',
    })
    kpi(s, 6.85, 1.2, 2.8, 1.05, 'Forecast landing', fm(D.fc), D.t ? `${pct(D.fc, D.t)} of ${fm(D.t)}` : '', null, true)
    kpi(
      s,
      6.85,
      2.38,
      2.8,
      1.05,
      gap > 0 ? 'Still to close' : 'Ahead of target',
      fm(Math.abs(gap)),
      gap > 0 ? `${fm(D.need)} needed per month` : 'keep the run-rate',
      gap > 0 ? PC.tom : PC.dkgreen,
    )
    const pipeFY = sum(pipelineRows(projects, idx, D.closed, y).map((r) => r.fy))
    kpi(
      s,
      6.85,
      3.56,
      2.8,
      1.05,
      'Open pipeline this year',
      fm(pipeFY),
      gap > 0 ? `covers ${pct(pipeFY, gap)} of the gap` : 'upside to forecast',
      pipeFY >= gap ? PC.dkgreen : PC.amber,
    )
  }

  if (opt.customers) {
    agenda.push('Customers & growth')
    const s = content('Revenue by customer', `FY${y} forecast (actual + projected) · top customers`)
    const g = groupDim(D, 'account')
      .filter((o) => o.fc > 0)
      .sort((a, b) => b.fc - a.fc)
    const top = g.slice(0, 8)
    const tot = sum(g.map((o) => o.fc)) || 1
    if (!g.length) empty(s, `No customer revenue for FY${y} yet.`)
    else {
      s.addChart(
        pres.ChartType.bar,
        [
          { name: 'Actual', labels: top.map((o) => o.label), values: top.map((o) => Math.round(o.act)) },
          { name: 'Still projected', labels: top.map((o) => o.label), values: top.map((o) => Math.round(o.rem)) },
        ],
        {
          x: 0.3,
          y: 1.15,
          w: 6.35,
          h: 3.85,
          ...base,
          barDir: 'bar',
          barGrouping: 'stacked',
          chartColors: [PC.navy, PC.paleSteel],
          // largest customer on top; pptxgenjs writes the value as is but only types 'minMax'
          catAxisOrientation: 'maxMin' as 'minMax',
          showLegend: true,
          legendPos: 'b',
        },
      )
      hl(
        s,
        6.85,
        1.2,
        2.8,
        3.8,
        [
          `${g[0].label} is the largest customer at ${fm(g[0].fc)} (${Math.round((g[0].fc / tot) * 100)}%).`,
          `Top 5 customers make up ${Math.round((sum(g.slice(0, 5).map((o) => o.fc)) / tot) * 100)}% of revenue.`,
          `${g.length} customers billing in FY${y}.`,
        ],
        'Concentration',
      )
    }

    const s2 = content('Growth vs last year', `FY${y} forecast compared with FY${y - 1}`)
    const mv = groupDim(D, 'account')
      .map((o) => ({ ...o, d: o.fc - o.py }))
      .filter((o) => Math.abs(o.d) > 1)
    const up = mv
      .filter((o) => o.d > 0)
      .sort((a, b) => b.d - a.d)
      .slice(0, 6)
    const dn = mv
      .filter((o) => o.d < 0)
      .sort((a, b) => a.d - b.d)
      .slice(0, 6)
    s2.addChart(
      pres.ChartType.bar,
      [
        { name: `FY${y - 1}`, labels: ['Same months', 'Full year'], values: [Math.round(D.pyYtd), Math.round(D.pyFull)] },
        { name: `FY${y}`, labels: ['Same months', 'Full year'], values: [Math.round(D.act), Math.round(D.fc)] },
      ],
      {
        x: 0.3,
        y: 1.15,
        w: 4.2,
        h: 3.85,
        ...base,
        valAxisLabelFormatCode: '$#,##0.0,,"M"',
        barGrouping: 'clustered',
        chartColors: ['9FB2C3', PC.navy],
        showValue: true,
        dataLabelFormatCode: '$#,##0.0,,"M"',
        showLegend: true,
        legendPos: 'b',
      },
    )
    tbl(
      s2,
      ['Growing', 'Change'],
      up.map((o) => [o.label, { text: '+' + fm(o.d), options: { color: PC.dkgreen, bold: true, align: 'right' } }]),
      { x: 4.75, y: 1.2, w: 2.35, colW: [1.5, 0.85] },
    )
    tbl(
      s2,
      ['Declining', 'Change'],
      dn.map((o) => [o.label, { text: '-' + fm(-o.d), options: { color: PC.tom, bold: true, align: 'right' } }]),
      { x: 7.25, y: 1.2, w: 2.4, colW: [1.55, 0.85] },
    )
  }

  if (opt.wins) {
    agenda.push('New wins')
    const s = content('New wins', `Opportunities won in FY${y}`)
    const wins = newWins(projects, idx, D.closed, y, roles)
    if (!wins.length) empty(s, `No new wins recorded for FY${y} yet. Mark pipeline opportunities as Won to see them here.`)
    else {
      kpi(s, 0.35, 1.2, 2.2, 1.05, 'New wins', String(wins.length), `FY${y}`, null, true)
      kpi(s, 0.35, 2.38, 2.2, 1.05, `Value FY${y}`, fm(sum(wins.map((w) => w.fy))), 'actual + projected')
      kpi(s, 0.35, 3.56, 2.2, 1.05, `Value FY${y + 1}`, fm(sum(wins.map((w) => w.nx))), 'projected')
      tbl(
        s,
        ['Customer', 'Project', 'Won', 'Sr. manager', 'Team', `FY${y}`, `FY${y + 1}`],
        wins
          .slice(0, 10)
          .map((w) => [
            accountOf(w.p),
            w.p.name.slice(0, 40),
            fmtDate(w.p.won_at),
            w.p.sr_manager_name ?? '',
            right(w.team == null ? '–' : String(w.team)),
            right(fm(w.fy)),
            right(fm(w.nx)),
          ]),
        { x: 2.75, y: 1.2, w: 6.9, colW: [1.15, 2.2, 0.85, 0.95, 0.45, 0.65, 0.65] },
      )
    }
  }

  if (opt.pipeline) {
    agenda.push('Pipeline')
    const pipe = pipelineRows(projects, idx, D.closed, y)
    const s = content('Pipeline', `Open opportunities by stage · FY${y} value and weighted by win probability`)
    if (!pipe.length) empty(s, 'No open pipeline opportunities.')
    else {
      const st = stageSummary(pipe)
      const labels = st.map((o) => `${o.stage} (${o.n})`)
      s.addChart(
        pres.ChartType.bar,
        [
          { name: 'Pipeline value', labels, values: st.map((o) => Math.round(o.value)) },
          { name: 'Weighted', labels, values: st.map((o) => Math.round(o.weighted)) },
        ],
        { x: 0.3, y: 1.15, w: 5.2, h: 3.85, ...base, barGrouping: 'clustered', chartColors: [PC.steel, PC.green], showValue: true, showLegend: true, legendPos: 'b' },
      )
      const fy = sum(pipe.map((p) => p.fy))
      kpi(s, 5.7, 1.2, 1.9, 1.05, `Pipeline FY${y}`, fm(fy), `${pipe.length} opportunities`, null, true)
      kpi(s, 7.75, 1.2, 1.9, 1.05, 'Weighted', fm(sum(pipe.map((p) => (p.fy * p.prob) / 100))), 'by win probability')
      const nego = st.find((o) => o.stage === 'Negotiating')
      hl(
        s,
        5.7,
        2.4,
        3.95,
        2.6,
        [
          `Confirmed forecast ${fm(D.fc)} + pipeline ${fm(fy)} = ${fm(D.fc + fy)}${D.t ? ` (${pct(D.fc + fy, D.t)} of target)` : ''}.`,
          nego?.n ? `${nego.n} deal${nego.n === 1 ? '' : 's'} in negotiation worth ${fm(nego.value)}.` : '',
        ].filter(Boolean),
      )

      const s2 = content('Top opportunities', `Ranked by value · FY${y} and FY${y + 1}`)
      tbl(
        s2,
        ['Customer', 'Opportunity', 'Stage', 'Win %', 'Value', 'Close', `FY${y}`, `FY${y + 1}`],
        pipe
          .slice(0, 12)
          .map((r) => [
            accountOf(r.p),
            r.p.name.slice(0, 40),
            r.stage,
            `${r.prob}%`,
            right(r.p.value ? fm(r.p.value) : '–'),
            r.p.close_date ? fmtDate(r.p.close_date) : '–',
            right(fm(r.fy)),
            right(fm(r.nx)),
          ]),
        { x: 0.35, y: 1.2, w: 9.3, colW: [1.35, 2.85, 0.95, 0.6, 0.9, 0.95, 0.85, 0.85] },
      )
    }
  }

  if (opt.risks) {
    agenda.push('Delivery risks')
    const s = content('Delivery risks: work at risk', 'Projects delivering without a PO or contract · revenue still to bill')
    const wl = warList(projects, idx, D.closed, y)
    const overdue = wl.filter((r) => r.urgency === 'overdue').length
    const soon = wl.filter((r) => r.urgency === 'soon').length
    const withDays = wl.filter((r) => r.days != null)
    kpi(s, 0.35, 1.15, 2.2, 1.05, 'Projects in WAR', String(wl.length), `${overdue} overdue`, wl.length ? PC.amber : null, true)
    kpi(s, 2.7, 1.15, 2.2, 1.05, 'WAR revenue still to bill', fm(sum(wl.map((r) => r.rem))), `FY${y}`)
    kpi(
      s,
      5.05,
      1.15,
      2.2,
      1.05,
      'Average days in WAR',
      withDays.length ? String(Math.round(sum(withDays.map((r) => r.days)) / withDays.length)) : '–',
      'since WAR start',
    )
    kpi(s, 7.4, 1.15, 2.25, 1.05, 'Ending within 14 days', String(soon), 'WAR end date close', soon ? PC.tom : null)
    if (!wl.length) empty(s, 'No projects in Work at Risk.')
    else {
      tbl(
        s,
        ['WAR project', 'Customer', 'Sr. manager', 'WAR since', 'Days', 'WAR end', `Still to bill FY${y}`],
        [...wl]
          .sort((a, b) => (b.days ?? 0) - (a.days ?? 0))
          .slice(0, 9)
          .map((r) => [
            r.project.name.slice(0, 36),
            accountOf(r.project),
            r.project.sr_manager_name ?? '',
            r.since ? fmtDate(r.since) : '–',
            right(r.days == null ? '–' : String(r.days)),
            r.urgency === 'none' ? 'Not set' : r.label,
            right(fm(r.rem)),
          ]),
        { x: 0.35, y: 2.4, w: 9.3, colW: [2.6, 1.5, 1.3, 0.95, 0.55, 1.4, 1.0] },
      )
    }
  }

  // Agenda (Actalent template: navy corner triangles, AGENDA with green cross-hair lines, green "+" bullets)
  ag.background = { color: 'FFFFFF' }
  ag.addShape(pres.ShapeType.rtTriangle, { x: 0, y: 0, w: 1.07, h: 2.7, flipV: true, fill: { color: PC.navy }, line: { color: PC.navy, width: 0 } })
  ag.addShape(pres.ShapeType.rtTriangle, { x: 8.92, y: 2.925, w: 1.08, h: 2.7, flipH: true, fill: { color: PC.navy }, line: { color: PC.navy, width: 0 } })
  ag.addShape(pres.ShapeType.line, { x: 1.05, y: 2.1, w: 0, h: 1.35, line: { color: PC.green, width: 2 } })
  ag.addShape(pres.ShapeType.line, { x: 0.63, y: 3.07, w: 3.41, h: 0, line: { color: PC.green, width: 2 } })
  ag.addText('AGENDA', { x: 1.14, y: 2.22, w: 2.9, h: 0.78, fontSize: 36, bold: true, color: PC.navy, valign: 'middle', margin: 0, charSpacing: 1 })
  ag.addImage({ data: I.ampD.d, x: 8.39, y: 0.22, w: 1.12, h: (1.12 * I.ampD.h) / I.ampD.w })
  agenda.forEach((t, i) => {
    ag.addText('+', { x: 4.36, y: 1.3 + i * 0.31, w: 0.25, h: 0.28, fontSize: 13, color: PC.green, margin: 0 })
    ag.addText(t, { x: 4.69, y: 1.3 + i * 0.31, w: 4.2, h: 0.28, fontSize: 12.5, color: PC.grey, margin: 0 })
  })
  ag.addText('2', { x: 0.32, y: 5.28, w: 0.4, h: 0.25, fontSize: 9, color: '8794A0', margin: 0 })

  // Thank you
  {
    const s = pres.addSlide()
    s.background = { data: I.bg.d }
    s.addText('Thank You', { x: 5, y: 2.1, w: 4.6, h: 0.9, fontSize: 34, bold: true, color: 'FFFFFF', align: 'right', margin: 0 })
    s.addImage({ data: I.ampW.d, x: 8.4, y: 4.72, w: 1.3, h: (1.3 * I.ampW.h) / I.ampW.w })
  }
  return (await pres.write({ outputType: 'blob' })) as Blob
}

/** Save a blob as a file through a temporary download link. */
export function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 4000)
}
