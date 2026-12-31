import clsx from 'clsx'
import { Download, TrendingDown, TrendingUp } from 'lucide-react'
import { motion } from 'motion/react'
import { useMemo, useState } from 'react'
import { AnimatedNumber, Card, CardTitle, Segmented, soft } from '../components/ui'
import { REGIONS, TODAY, iso, rupees, today, type Region } from '../lib/data'
import { isSample } from '../lib/sample'
import { useApp, useRole } from '../lib/store'

type Range = 'month' | 'last' | '30' | 'year'
const RANGES: { value: Range; label: string }[] = [
  { value: 'month', label: 'This month' }, { value: 'last', label: 'Last month' }, { value: '30', label: '30 days' }, { value: 'year', label: 'This year' },
]

function bounds(r: Range): { from: string; to: string; prevFrom: string; prevTo: string; byMonth: boolean } {
  const y = today.getFullYear(), m = today.getMonth()
  const d = (yy: number, mm: number, dd: number) => iso(new Date(yy, mm, dd))
  if (r === 'month') return { from: d(y, m, 1), to: TODAY, prevFrom: d(y, m - 1, 1), prevTo: d(y, m - 1, today.getDate()), byMonth: false }
  if (r === 'last') return { from: d(y, m - 1, 1), to: d(y, m, 0), prevFrom: d(y, m - 2, 1), prevTo: d(y, m - 1, 0), byMonth: false }
  if (r === '30') return { from: d(y, m, today.getDate() - 29), to: TODAY, prevFrom: d(y, m, today.getDate() - 59), prevTo: d(y, m, today.getDate() - 30), byMonth: false }
  return { from: d(y, 0, 1), to: TODAY, prevFrom: d(y - 1, 0, 1), prevTo: d(y - 1, m, today.getDate()), byMonth: true }
}

export function Reports() {
  const { owner } = useRole()
  if (!owner) return <Card><p className="text-[14px] text-ink-2">Reports are only for the clinic owner.</p></Card>
  return <ReportsInner />
}

function ReportsInner() {
  const { invoices, patients, appointments, clinic } = useApp()
  const physio = clinic.type === 'physio'
  const [range, setRange] = useState<Range>('month')
  const [withSample, setWithSample] = useState(true)
  const hasSample = patients.some((p) => isSample(p.id))
  const b = bounds(range)
  const keep = (pid: string) => withSample || !isSample(pid)

  const r = useMemo(() => {
    const inR = (dt: string, f = b.from, t = b.to) => dt >= f && dt <= t
    const inv = invoices.filter((i) => keep(i.patientId))
    const paid = inv.filter((i) => i.status === 'paid')
    const collected = paid.filter((i) => inR(i.date)).reduce((a, i) => a + i.total, 0)
    const collectedPrev = paid.filter((i) => inR(i.date, b.prevFrom, b.prevTo)).reduce((a, i) => a + i.total, 0)
    const sessions = patients.filter((p) => keep(p.id)).flatMap((p) => p.sessions.map((s) => ({ ...s, patientId: p.id, region: p.region })))
    const sess = sessions.filter((s) => inR(s.date)).length
    const sessPrev = sessions.filter((s) => inR(s.date, b.prevFrom, b.prevTo)).length
    const firstSeen = (pid: string) => { const p = patients.find((x) => x.id === pid); if (!p) return ''; return (p.consentAt?.slice(0, 10)) ?? p.sessions[0]?.date ?? '' }
    const newP = patients.filter((p) => keep(p.id) && inR(firstSeen(p.id))).length
    const pkgItems = inv.filter((i) => inR(i.date)).flatMap((i) => i.items.filter((x) => /package/i.test(x.label) && x.amount > 0))
    const due = inv.filter((i) => i.status === 'due').reduce((a, i) => a + i.total, 0)
    const appts = appointments.filter((a) => keep(a.patientId) && inR(a.date) && a.date <= TODAY)
    const noShow = appts.filter((a) => a.status === 'no-show').length
    const attended = appts.filter((a) => a.status === 'done').length

    // income per day (or per month for the year view)
    const buckets: { key: string; label: string; total: number }[] = []
    if (b.byMonth) {
      for (let mm = 0; mm <= today.getMonth(); mm++) {
        const key = `${today.getFullYear()}-${String(mm + 1).padStart(2, '0')}`
        buckets.push({ key, label: new Date(today.getFullYear(), mm, 1).toLocaleDateString('en-IN', { month: 'short' }), total: 0 })
      }
      for (const i of paid) { const bk = buckets.find((x) => i.date.startsWith(x.key)); if (bk && inR(i.date)) bk.total += i.total }
    } else {
      const start = new Date(b.from + 'T00:00:00'), end = new Date(b.to + 'T00:00:00')
      for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) buckets.push({ key: iso(d), label: String(d.getDate()), total: 0 })
      for (const i of paid) { const bk = buckets.find((x) => x.key === i.date); if (bk) bk.total += i.total }
    }
    const modes = (['UPI', 'Cash', 'Card'] as const).map((m) => ({ m, v: paid.filter((i) => inR(i.date) && i.mode === m).reduce((a, i) => a + i.total, 0) }))
    const fromPackages = paid.filter((i) => inR(i.date) && i.mode === 'Package').length

    // busiest hours: weekday × hour, from appointments that happened or are booked in range
    const grid = Array.from({ length: 6 }, () => Array(12).fill(0) as number[]) // Mon–Sat, 9am–8pm
    for (const a of appointments.filter((x) => keep(x.patientId) && inR(x.date) && x.status !== 'no-show')) {
      const wd = (new Date(a.date + 'T00:00:00').getDay() + 6) % 7, h = Number(a.time.slice(0, 2)) - 9
      if (wd < 6 && h >= 0 && h < 12) grid[wd][h]++
    }
    const regions = Object.keys(REGIONS).map((rg) => ({ rg: rg as Region, n: sessions.filter((s) => inR(s.date) && s.region === rg).length })).filter((x) => x.n > 0).sort((a, b2) => b2.n - a.n)
    const owed = patients.filter((p) => keep(p.id) && p.pkg).reduce((acc, p) => { const left = p.pkg!.total - p.pkg!.used; return { n: acc.n + left, v: acc.v + Math.round((p.pkg!.paid / p.pkg!.total) * left) } }, { n: 0, v: 0 })
    return { collected, collectedPrev, sess, sessPrev, newP, pkgCount: pkgItems.length, pkgValue: pkgItems.reduce((a, x) => a + x.amount, 0), due, noShow, attended, buckets, modes, fromPackages, grid, regions, owed, invoicesInRange: inv.filter((i) => inR(i.date)) }
  }, [invoices, patients, appointments, b.from, b.to, b.prevFrom, b.prevTo, b.byMonth, withSample]) // eslint-disable-line react-hooks/exhaustive-deps

  const exportCsv = () => {
    const esc = (v: unknown) => { const t = String(v ?? ''); return /[",\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t }
    const rows = [['Bill', 'Date', 'Patient', 'Items', 'Amount', 'Paid by', 'Status'], ...r.invoicesInRange.map((i) => [i.id, i.date, patients.find((p) => p.id === i.patientId)?.name ?? '', i.items.map((x) => x.label).join('; '), i.total, i.mode, i.status])]
    const blob = new Blob(['﻿' + rows.map((x) => x.map(esc).join(',')).join('\n')], { type: 'text/csv;charset=utf-8' })
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `sahaj-bills-${b.from}-to-${b.to}.csv`; a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 2000)
  }

  const maxDay = Math.max(1, ...r.buckets.map((x) => x.total))
  const maxCell = Math.max(1, ...r.grid.flat())
  const modeTotal = Math.max(1, r.modes.reduce((a, x) => a + x.v, 0))
  const rate = r.attended + r.noShow ? Math.round((r.noShow / (r.attended + r.noShow)) * 100) : 0
  const periodName = RANGES.find((x) => x.value === range)!.label.toLowerCase()

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[34px] sm:text-[42px] font-bold tracking-[-0.045em] leading-none pt-2">Reports</h1>
          <p className="text-[14px] text-ink-3 mt-2">{fmt(b.from)} to {fmt(b.to)}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Segmented value={range} onChange={setRange} options={RANGES} />
          <button type="button" onClick={exportCsv} className="h-10 px-3.5 rounded-[12px] border border-line-2 bg-surface text-[13px] font-semibold inline-flex items-center gap-2 hover:border-ink-4"><Download size={15} />Bills CSV</button>
        </div>
      </div>
      {hasSample && (
        <label className="self-start inline-flex items-center gap-2 text-[13px] text-ink-2 cursor-pointer">
          <input type="checkbox" checked={withSample} onChange={(e) => setWithSample(e.target.checked)} className="w-4 h-4 accent-[rgb(var(--accent))]" />Include sample patients
        </label>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Kpi label="Collected" value={r.collected} money prev={r.collectedPrev} hero />
        <Kpi label={physio ? 'Sessions done' : 'Visits done'} value={r.sess} prev={r.sessPrev} />
        <Kpi label="New patients" value={r.newP} />
        <Kpi label="Packages sold" value={r.pkgCount} sub={r.pkgValue ? rupees(r.pkgValue) : 'none yet'} />
      </div>

      <div className="grid xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] gap-5 items-start">
        <Card className="overflow-hidden">
          <CardTitle sub={b.byMonth ? 'Money collected each month' : 'Money collected each day'}>Income</CardTitle>
          {r.collected === 0 ? <p className="text-[14px] text-ink-3 py-10 text-center">No payments in this period yet.</p> : (
            <div className="flex items-end gap-[3px] h-[190px] pt-6 relative" role="img" aria-label={`Income ${periodName}, highest ${rupees(maxDay)}`}>
              <div className="absolute inset-x-0 top-6 border-t border-dashed border-line" /><span className="absolute right-0 top-0 text-[11px] text-ink-3 num">{rupees(maxDay)}</span>
              {r.buckets.map((x, i) => (
                <div key={x.key} className="group relative flex-1 h-full flex flex-col justify-end items-center min-w-0">
                  <motion.div className={clsx('w-full max-w-[28px] rounded-t-[4px]', x.total ? 'bg-accent' : 'bg-ink/[.06]')} style={{ minHeight: 2 }}
                    initial={{ height: 0 }} animate={{ height: `${(x.total / maxDay) * 100}%` }} transition={{ ...soft, delay: i * 0.012 }} />
                  {x.total > 0 && <span className="pointer-events-none absolute -top-1 -translate-y-full opacity-0 group-hover:opacity-100 transition-opacity z-10 whitespace-nowrap rounded-[8px] bg-ink text-on text-[11.5px] px-2 py-1 num">{b.byMonth ? x.label : fmt(x.key)}: {rupees(x.total)}</span>}
                  {(b.byMonth || i % Math.ceil(r.buckets.length / 10) === 0) && <span className="absolute -bottom-5 text-[10.5px] text-ink-3">{x.label}</span>}
                </div>
              ))}
            </div>
          )}
          <div className="h-5" />
        </Card>

        <div className="flex flex-col gap-5">
          <Card>
            <CardTitle sub={r.fromPackages ? `Plus ${r.fromPackages} sessions taken from packages` : undefined}>How patients paid</CardTitle>
            <ul className="flex flex-col gap-3">
              {r.modes.map(({ m, v }) => (
                <li key={m}>
                  <div className="flex justify-between text-[13.5px]"><span className="font-medium">{m}</span><span className="num font-semibold">{rupees(v)}</span></div>
                  <div className="h-2 mt-1.5 rounded-full bg-ink/[.06] overflow-hidden"><motion.div className="h-full bg-accent rounded-full" initial={{ width: 0 }} animate={{ width: `${(v / modeTotal) * 100}%` }} transition={soft} /></div>
                </li>
              ))}
            </ul>
          </Card>
          <Card>
            <CardTitle>Money to watch</CardTitle>
            <dl className="grid grid-cols-2 gap-4">
              <div><dt className="text-[12.5px] text-ink-3 font-medium">Unpaid bills</dt><dd className={clsx('text-[24px] font-bold num tracking-[-0.03em]', r.due && 'text-warn-ink')}>{rupees(r.due)}</dd></div>
              <div><dt className="text-[12.5px] text-ink-3 font-medium">Sessions owed on packages</dt><dd className="text-[24px] font-bold num tracking-[-0.03em]">{r.owed.n}</dd><dd className="text-[12px] text-ink-3">worth {rupees(r.owed.v)}, already paid</dd></div>
            </dl>
          </Card>
        </div>
      </div>

      <div className="grid xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] gap-5 items-start">
        <Card>
          <CardTitle sub="Appointments by day and hour. Darker means busier.">Busiest times</CardTitle>
          <div className="overflow-x-auto scroll-thin">
            <table className="border-separate border-spacing-[3px] min-w-[520px]">
              <thead><tr><th />{Array.from({ length: 12 }, (_, h) => <th key={h} className="text-[10.5px] font-medium text-ink-3 num">{((h + 9 + 11) % 12) + 1}{h + 9 < 12 ? 'a' : 'p'}</th>)}</tr></thead>
              <tbody>
                {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d, wd) => (
                  <tr key={d}>
                    <th className="text-[11.5px] font-medium text-ink-3 pr-2 text-left">{d}</th>
                    {r.grid[wd].map((n, h) => (
                      <td key={h} title={`${d} ${((h + 9 + 11) % 12) + 1}${h + 9 < 12 ? ' am' : ' pm'}: ${n} appointment${n === 1 ? '' : 's'}`}
                        className="w-9 h-8 rounded-[6px] text-center text-[11px] num font-semibold"
                        style={{ background: n ? `rgb(var(--accent) / ${0.15 + (n / maxCell) * 0.85})` : 'rgb(var(--ink) / .04)', color: n / maxCell > 0.55 ? '#fff' : 'rgb(var(--ink-2))' }}>
                        {n || ''}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
        <Card>
          <CardTitle sub="Sessions in this period">What you treated</CardTitle>
          {r.regions.length === 0 ? <p className="text-[14px] text-ink-3">No sessions in this period.</p> : (
            <ul className="flex flex-col gap-3">
              {r.regions.map(({ rg, n }) => (
                <li key={rg}>
                  <div className="flex justify-between text-[13.5px]"><span className="font-medium">{rg}</span><span className="num font-semibold">{n}</span></div>
                  <div className="h-2 mt-1.5 rounded-full bg-ink/[.06] overflow-hidden"><motion.div className="h-full bg-accent rounded-full" initial={{ width: 0 }} animate={{ width: `${(n / r.regions[0].n) * 100}%` }} transition={soft} /></div>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-5 pt-4 border-t border-line text-[13.5px] flex justify-between"><span className="text-ink-3">Missed appointments</span><span className="font-semibold num">{r.noShow} <span className="text-ink-3 font-normal">({rate}%)</span></span></div>
        </Card>
      </div>
    </div>
  )
}

function fmt(isoDate: string) { return new Date(isoDate + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) }

function Kpi({ label, value, prev, money, sub, hero }: { label: string; value: number; prev?: number; money?: boolean; sub?: string; hero?: boolean }) {
  const delta = prev != null && prev > 0 ? Math.round(((value - prev) / prev) * 100) : null
  return (
    <div className={clsx('rounded-[24px] p-5 border flex flex-col gap-2 min-h-[128px]', hero ? 'grad text-white border-transparent shadow-glow' : 'bg-surface border-line shadow-card')}>
      <div className={clsx('text-[13px] font-semibold', hero ? 'text-white/85' : 'text-ink-3')}>{label}</div>
      <AnimatedNumber value={value} format={money ? (n) => rupees(Math.round(n)) : undefined} className="text-[32px] font-bold leading-none tracking-[-0.04em]" />
      <div className={clsx('text-[12.5px] mt-auto', hero ? 'text-white/85' : 'text-ink-3')}>
        {delta != null ? <span className="inline-flex items-center gap-1 font-semibold">{delta >= 0 ? <TrendingUp size={14} /> : <TrendingDown size={14} />}{delta >= 0 ? '+' : ''}{delta}% vs previous</span> : sub ?? (prev === 0 ? 'nothing in the previous period' : '')}
      </div>
    </div>
  )
}
