import { ChevronRight, IndianRupee, Plus, Receipt } from 'lucide-react'
import { useState } from 'react'
import { Badge, Button, Card, Empty, Modal, Segmented } from '../components/ui'
import { BillDialog } from '../components/Bill'
import { CustomBillDialog } from '../components/CustomBill'
import { TODAY, addDays, fmtDate, iso, rupees, today, type Invoice } from '../lib/data'
import { useApp } from '../lib/store'

export function Billing() {
  const { invoices, patients, collectDue, go } = useApp()
  const [range, setRange] = useState<'today' | 'week' | 'all'>('week')
  const [collect, setCollect] = useState<Invoice | null>(null)
  const [mode, setMode] = useState<Invoice['mode']>('UPI')
  const [open, setOpen] = useState<Invoice | null>(null)
  const [making, setMaking] = useState(false)
  const from = range === 'today' ? TODAY : range === 'week' ? iso(addDays(today, -6)) : '0000'
  const list = invoices.filter((i) => i.date >= from)
  const paid = list.filter((i) => i.status === 'paid')
  const sum = (arr: Invoice[]) => arr.reduce((a, b) => a + b.total, 0)
  const byMode = (['UPI', 'Cash', 'Card'] as const).map((m) => ({ m, v: sum(paid.filter((i) => i.mode === m)) }))
  const total = sum(paid)
  const due = invoices.filter((i) => i.status === 'due')
  const pat = (id: string) => patients.find((p) => p.id === id)

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="text-[34px] sm:text-[42px] font-bold tracking-[-0.045em] leading-none pt-2">Billing</h1><p className="text-[13.5px] text-ink-3">Bills, payments and money still due</p></div>
        <div className="flex flex-wrap items-center gap-2">
          <Segmented value={range} onChange={setRange} options={[{ value: 'today', label: 'Today' }, { value: 'week', label: '7 days' }, { value: 'all', label: 'All' }]} />
          <Button variant="primary" onClick={() => setMaking(true)}><Plus size={16} />New bill</Button>
        </div>
      </div>
      <div className="grid md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] xl:grid-cols-[320px_minmax(0,1fr)] gap-5 items-start">
        <div className="flex flex-col gap-5">
          <Card>
            <div className="text-[12.5px] text-ink-3 font-medium">Collected</div>
            <div className="num text-[44px] font-bold tracking-[-0.045em] leading-none mt-1">{rupees(total)}</div>
            <div className="mt-4 flex flex-col gap-2.5">
              {byMode.map(({ m, v }) => (
                <div key={m}>
                  <div className="flex justify-between text-[13px]"><span>{m}</span><span className="num font-medium">{rupees(v)}</span></div>
                  <div className="h-2 rounded-full bg-ink/[.06] mt-1 overflow-hidden"><div className="h-full bg-accent rounded-full" style={{ width: `${total ? (v / total) * 100 : 0}%` }} /></div>
                </div>
              ))}
            </div>
          </Card>
          <Card>
            <div className="flex items-center justify-between"><div className="text-[15px] font-semibold">Money due</div><span className="num font-semibold text-warn-ink">{rupees(sum(due))}</span></div>
            {due.length === 0 ? <p className="text-[13.5px] text-ink-3 mt-2">Nothing pending.</p> : (
              <ul className="mt-3 flex flex-col gap-2">{due.map((i) => (
                <li key={i.id} className="flex items-center gap-3"><div className="flex-1 min-w-0"><div className="text-[14px] font-medium truncate">{pat(i.patientId)?.name}</div><div className="text-[12px] text-ink-3">{i.id} · {fmtDate(i.date)}</div></div>
                  <Button size="sm" variant="ghost" onClick={() => setOpen(i)} aria-label={`Bill for ${pat(i.patientId)?.name}: send or print`}>Send</Button>
                  <Button size="sm" onClick={() => { setMode('UPI'); setCollect(i) }}>Collect {rupees(i.total)}</Button></li>
              ))}</ul>
            )}
          </Card>
        </div>
        <Card pad={false} className="min-w-0 overflow-hidden">
          {list.length === 0 ? <Empty icon={<Receipt size={22} />} title="No bills in this period" /> : (
            <div className="overflow-x-auto"><table className="w-full text-[14px]">
              <thead><tr className="text-left text-[12px] text-ink-3 border-b border-line"><th className="font-semibold px-3 sm:px-5 py-3">Bill</th><th className="font-semibold px-3 py-3">Patient</th><th className="font-semibold px-3 py-3 hidden sm:table-cell">For</th><th className="font-semibold px-3 py-3 text-right">Amount</th><th className="font-semibold px-3 sm:px-5 py-3">Status</th><th className="w-10 hidden sm:table-cell"><span className="sr-only">Open</span></th></tr></thead>
              <tbody>{list.map((i) => (
                <tr key={i.id} className="border-b border-line last:border-0 hover:bg-ink/[.025] cursor-pointer" onClick={() => setOpen(i)}>
                  <td className="px-3 sm:px-5 py-3 whitespace-nowrap"><button type="button" className="font-medium num hover:underline" onClick={(e) => { e.stopPropagation(); setOpen(i) }} aria-label={`Open bill ${i.id}: print or send`}>{i.id}</button><div className="text-[12px] text-ink-3">{fmtDate(i.date)}</div></td>
                  <td className="px-3 py-3"><button type="button" className="font-medium hover:underline text-left" onClick={(e) => { e.stopPropagation(); go('patient', i.patientId) }}>{pat(i.patientId)?.name}</button></td>
                  <td className="px-3 py-3 hidden sm:table-cell text-ink-2 max-w-[260px] truncate">{i.items.map((x) => x.label).join(', ')}</td>
                  <td className="px-3 py-3 text-right num font-semibold whitespace-nowrap">{i.total ? rupees(i.total) : '—'}</td>
                  <td className="px-3 sm:px-5 py-3">{i.status === 'due' ? <Badge tone="warn">Due</Badge> : <Badge tone={i.mode === 'Package' ? 'accent' : 'good'}>{i.mode === 'Package' ? 'Package' : `Paid · ${i.mode}`}</Badge>}</td>
                  <td className="pr-4 text-ink-4 hidden sm:table-cell"><ChevronRight size={16} /></td>
                </tr>
              ))}</tbody>
            </table></div>
          )}
        </Card>
      </div>
      <BillDialog inv={open} onClose={() => setOpen(null)} />
      <CustomBillDialog open={making} onClose={() => setMaking(false)} onMade={(inv) => { setRange('all'); setOpen(inv) }} />
      <Modal open={!!collect} onClose={() => setCollect(null)} title="Collect payment"
        footer={<><Button onClick={() => setCollect(null)}>Cancel</Button><Button variant="primary" onClick={() => { if (collect) collectDue(collect.id, mode); setCollect(null) }}><IndianRupee size={16} />Mark {collect ? rupees(collect.total) : ''} paid</Button></>}>
        {collect && <div className="flex flex-col gap-4"><p className="text-[14px]">{pat(collect.patientId)?.name} · {collect.items.map((x) => x.label).join(', ')} · {fmtDate(collect.date)}</p>
          <Segmented size="md" value={mode} onChange={setMode} options={[{ value: 'UPI', label: 'UPI' }, { value: 'Cash', label: 'Cash' }, { value: 'Card', label: 'Card' }]} /></div>}
      </Modal>
    </div>
  )
}
