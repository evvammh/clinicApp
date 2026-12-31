// Sahaj admin console: every clinic, its plan, payments, discounts and extensions.
// Only the admin login (users.superadmin) gets here, and it never sees any clinic's patients.
import clsx from 'clsx'
import { Ban, CalendarPlus, ChevronRight, Copy, Gift, IndianRupee, KeyRound, LogOut, Moon, Plus, Printer, Search, Settings2, Sun, Wallet } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Logo, TypeIcon } from '../components/Art'
import { UpiQr } from '../components/Plan'
import { Aurora } from '../components/Shell'
import { Badge, Button, Card, Chip, Field, Input, Modal, Segmented, Select } from '../components/ui'
import { CLINIC_TYPES, TYPE_ORDER, type ClinicTypeKey } from '../lib/data'
import { api } from '../lib/api'
import {
  addDaysIso, ago, entryTitle, fmtDate, inr, methodLabel, METHODS, monthsEndIso, nextStart, planLine, printReceipt, stateLabel, STATE_TONE, todayIst, upiLink,
  type Payee, type PlanEntry, type PlanSummary,
} from '../lib/plans'
import { useApp } from '../lib/store'
import { withDr } from '../lib/util'

interface ClinicRow { id: string; name: string; type: ClinicTypeKey; doctor: string; city: string; createdAt: string; owner: { id: string; email: string; mustChange: number; lastLogin: string | null; lastSeen?: string | null } | null; lastActive: string | null; paid: number; plan: PlanSummary }
interface Overview { today: string; collectedThisMonth: number; clinics: ClinicRow[] }
interface Detail {
  clinic: { id: string; name: string; type: ClinicTypeKey; doctor: string; city: string; phone: string; address: string; createdAt: string }
  users: { id: string; email: string; name: string; role: string; active: number; mustChange: number; lastLogin: string | null; lastSeen?: string | null }[]
  entries: PlanEntry[]; plan: PlanSummary; usage: Record<string, number>
}
type Filter = 'all' | 'trial' | 'paid' | 'due' | 'ended'

const errMsg = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.')

export function Admin() {
  const { user, signOut, theme, setTheme, toast } = useApp()
  const [data, setData] = useState<Overview | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [open, setOpen] = useState<string | null>(null)
  const [newClinic, setNewClinic] = useState(false)
  const [settings, setSettings] = useState(false)
  const [payee, setPayee] = useState<Payee>({})

  const load = useCallback(() => api<Overview>('admin/overview').then((d) => { setData(d); setError(null) }).catch((e) => setError(errMsg(e))), [])
  useEffect(() => { void load(); void api<{ payee: Payee }>('admin/settings').then((r) => setPayee(r.payee)).catch(() => {}) }, [load])

  const due = (c: ClinicRow) => c.plan.state === 'active' && (c.plan.daysLeft ?? 99) <= 7
  const ended = (c: ClinicRow) => c.plan.state === 'grace' || c.plan.state === 'readonly'
  const list = useMemo(() => (data?.clinics ?? []).filter((c) => {
    const t = (c.name + ' ' + c.doctor + ' ' + c.city + ' ' + (c.owner?.email ?? '') + ' ' + (CLINIC_TYPES[c.type]?.label ?? '')).toLowerCase()
    if (q && !t.includes(q.toLowerCase())) return false
    if (filter === 'trial') return c.plan.trial && c.plan.state === 'active'
    if (filter === 'paid') return !c.plan.trial && c.plan.state === 'active'
    if (filter === 'due') return due(c)
    if (filter === 'ended') return ended(c)
    return true
  }).sort((a, b) => (a.plan.validUntil ?? '9999').localeCompare(b.plan.validUntil ?? '9999')), [data, q, filter])

  const clinics = data?.clinics ?? []
  const tiles = [
    { label: 'Collected this month', value: inr(data?.collectedThisMonth ?? 0), icon: <IndianRupee size={17} />, hero: true },
    { label: 'Clinics on a plan', value: String(clinics.filter((c) => c.plan.state === 'active').length), sub: `${clinics.filter((c) => c.plan.trial && c.plan.state === 'active').length} on free trial` },
    { label: 'Renewals due in 7 days', value: String(clinics.filter(due).length), sub: 'Send them a reminder', tone: clinics.some(due) ? 'warn' : undefined },
    { label: 'Ended', value: String(clinics.filter(ended).length), sub: `${clinics.filter((c) => c.plan.state === 'readonly').length} read-only`, tone: clinics.some(ended) ? 'bad' : undefined },
  ]

  return (
    <div className="min-h-screen relative">
      <Aurora />
      <header className="sticky top-0 z-30 border-b border-line bg-[rgb(var(--bg)/.85)] backdrop-blur-xl">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 h-16 flex items-center gap-3">
          <Logo size={34} />
          <div className="flex-1"><div className="text-[15px] font-bold tracking-[-0.02em]">Sahaj admin</div><div className="text-[12px] text-ink-3">{user?.email}</div></div>
          <Button size="sm" variant="ghost" aria-label="Switch theme" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>{theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}</Button>
          <Button size="sm" variant="ghost" onClick={() => void signOut()}><LogOut size={15} />Sign out</Button>
        </div>
      </header>

      <main className="relative max-w-[1200px] mx-auto px-4 sm:px-6 py-6 flex flex-col gap-5">
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex-1 min-w-[220px]"><h1 className="text-[34px] sm:text-[42px] font-bold tracking-[-0.045em] leading-none">Clinics</h1><p className="text-[13.5px] text-ink-3 mt-2">Plans, payments, discounts and logins</p></div>
          <Button onClick={() => setSettings(true)}><Settings2 size={16} />Payment settings</Button>
          <Button variant="primary" onClick={() => setNewClinic(true)}><Plus size={16} />New clinic</Button>
        </div>

        {!payee.upi && data && <div className="flex flex-wrap items-center gap-3 rounded-[18px] border border-dashed border-accent/50 bg-accent/[.05] px-4 py-3">
          <Wallet size={18} className="text-accent-ink" />
          <p className="flex-1 min-w-[220px] text-[13.5px] text-ink-2">Add your UPI ID so clinics see a QR code to pay you, and your details appear on their receipts.</p>
          <Button size="sm" onClick={() => setSettings(true)}>Add UPI ID</Button>
        </div>}

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {tiles.map((t) => (
            <div key={t.label} className={clsx('rounded-[22px] p-4 border', t.hero ? 'grad text-white border-transparent shadow-glow' : 'bg-surface border-line')}>
              <div className={clsx('text-[12.5px] font-medium', t.hero ? 'text-white/85' : 'text-ink-3')}>{t.label}</div>
              <div className={clsx('text-[28px] font-bold tracking-[-0.03em] mt-1', t.tone === 'warn' && 'text-warn-ink', t.tone === 'bad' && 'text-bad-ink')}>{data ? t.value : '—'}</div>
              {t.sub && <div className={clsx('text-[12px] mt-0.5', t.hero ? 'text-white/80' : 'text-ink-3')}>{t.sub}</div>}
            </div>
          ))}
        </div>

        <Card pad={false}>
          <div className="flex flex-wrap items-center gap-3 p-4 border-b border-line">
            <label className="relative flex-1 min-w-[200px]"><span className="sr-only">Search clinics</span>
              <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-3" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search clinic, doctor, city, type or email" className="w-full !pl-10 !h-11" />
            </label>
            <Segmented value={filter} onChange={setFilter} options={[{ value: 'all', label: 'All' }, { value: 'trial', label: 'Trial' }, { value: 'paid', label: 'Paid' }, { value: 'due', label: 'Due soon' }, { value: 'ended', label: 'Ended' }]} />
          </div>
          {error ? <p className="p-6 text-[14px] text-bad-ink">{error}</p> : !data ? <div className="m-4 h-32 shimmer rounded-[16px]" /> : list.length === 0 ? (
            <p className="p-8 text-center text-[14px] text-ink-3">{clinics.length ? 'No clinics match.' : 'No clinics yet. Add the first one with New clinic.'}</p>
          ) : (
            <ul className="divide-y divide-line">
              {list.map((c) => (
                <li key={c.id}>
                  <button type="button" onClick={() => setOpen(c.id)} className="w-full text-left flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3.5 hover:bg-ink/[.025]">
                    <TypeBadge type={c.type} />
                    <div className="flex-1 min-w-[180px]">
                      <div className="text-[15px] font-semibold">{c.name}</div>
                      <div className="text-[12.5px] text-ink-3">{withDr(c.doctor) || '—'}{c.city && ` · ${c.city}`} · {CLINIC_TYPES[c.type]?.label ?? c.type}</div>
                    </div>
                    <div className="min-w-[170px]">
                      <Badge tone={STATE_TONE[c.plan.state]}>{stateLabel(c.plan)}</Badge>
                      <div className="text-[12.5px] text-ink-3 mt-1">{c.plan.validUntil ? `Till ${fmtDate(c.plan.validUntil)}` : 'No plan set'}</div>
                    </div>
                    <div className="min-w-[110px] text-[12.5px] text-ink-3"><div className="text-ink text-[13.5px] font-medium">{inr(c.paid)}</div>paid in total</div>
                    <div className="min-w-[110px] text-[12.5px] text-ink-3"><div className="text-ink text-[13.5px] font-medium">{ago(c.lastActive)}</div>{c.owner?.mustChange ? 'Not signed in yet' : 'last active'}</div>
                    <ChevronRight size={18} className="text-ink-4 hidden sm:block" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </main>

      {open && <ClinicDialog id={open} payee={payee} onClose={() => setOpen(null)} onChanged={() => void load()} />}
      <NewClinicDialog open={newClinic} onClose={() => setNewClinic(false)} onCreated={() => void load()} />
      {settings && <PaymentSettings open payee={payee} onClose={() => setSettings(false)} onSaved={(p) => { setPayee(p); toast('Payment settings saved') }} />}
    </div>
  )
}

// ---------------------------------------------------------------- one clinic

function ClinicDialog({ id, payee, onClose, onChanged }: { id: string; payee: Payee; onClose: () => void; onChanged: () => void }) {
  const toast = useApp((s) => s.toast)
  const [d, setD] = useState<Detail | null>(null)
  const [act, setAct] = useState<null | 'payment' | 'extension' | 'adjust'>(null)
  const [voiding, setVoiding] = useState<PlanEntry | null>(null)
  const [temp, setTemp] = useState<{ email: string; temp: string } | null>(null)
  const load = useCallback(() => api<Detail>(`admin/clinics/${id}`).then(setD).catch((e) => toast(errMsg(e), 'info')), [id, toast])
  useEffect(() => { void load() }, [load])
  const changed = () => { void load(); onChanged() }
  const owner = d?.users.find((u) => u.role === 'owner')
  const receiptClinic = d ? { name: d.clinic.name, doctor: withDr(d.clinic.doctor), address: d.clinic.address, city: d.clinic.city, phone: d.clinic.phone } : null

  const reset = async () => {
    if (!owner) return
    try { const r = await api<{ tempPassword: string }>(`admin/users/${owner.id}/reset`, { method: 'POST' }); setTemp({ email: owner.email, temp: r.tempPassword }) } catch (e) { toast(errMsg(e), 'info') }
  }

  return (
    <Modal open onClose={onClose} title={d?.clinic.name ?? 'Clinic'} wide>
      {!d ? <div className="h-48 shimmer rounded-[16px]" /> : (
        <div className="flex flex-col gap-5">
          <div className="grid sm:grid-cols-2 gap-3">
            <div className="rounded-[18px] border border-line p-4">
              <div className="flex items-center gap-2"><Badge tone={STATE_TONE[d.plan.state]}>{stateLabel(d.plan)}</Badge></div>
              <div className="text-[22px] font-bold tracking-[-0.03em] mt-2">{d.plan.validUntil ? fmtDate(d.plan.validUntil) : 'No plan'}</div>
              <div className="text-[12.5px] text-ink-3">{planLine(d.plan)}</div>
            </div>
            <div className="rounded-[18px] border border-line p-4 text-[13px] text-ink-2 flex flex-col gap-1">
              <div className="font-semibold text-ink text-[14px]">{withDr(d.clinic.doctor)}</div>
              <div>{owner?.email ?? 'No owner login'} · {owner?.mustChange ? 'not signed in yet' : `last sign-in ${ago(owner?.lastLogin ?? null)} · last opened ${ago(owner?.lastSeen ?? null)}`}</div>
              <div>{[d.clinic.city, d.clinic.phone].filter(Boolean).join(' · ') || '—'}</div>
              <div className="text-ink-3">{d.usage.patient ?? 0} own patients · {d.usage.session ?? 0} sessions · {d.users.length} login{d.users.length === 1 ? '' : 's'}</div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button variant="primary" onClick={() => setAct('payment')}><IndianRupee size={16} />Record payment</Button>
            <Button onClick={() => setAct('extension')}><Gift size={16} />Extend free</Button>
            <Button onClick={() => setAct('adjust')}><CalendarPlus size={16} />Change end date</Button>
            {owner && <Button variant="ghost" onClick={() => void reset()}><KeyRound size={16} />New password for owner</Button>}
          </div>

          <ClinicTypeControl key={d.clinic.type} id={id} type={d.clinic.type} onChanged={changed} />

          {temp && <TempPassword email={temp.email} temp={temp.temp} name={withDr(d.clinic.doctor)} clinic={d.clinic.name} />}

          <div>
            <div className="text-[12.5px] font-semibold text-ink-2 mb-2">History</div>
            {d.entries.length === 0 ? <p className="text-[13.5px] text-ink-3">Nothing yet. Record a payment or give a free extension to start their plan.</p> : (
              <ul className="flex flex-col divide-y divide-line border border-line rounded-[16px]">
                {d.entries.map((e) => (
                  <li key={e.id} className={clsx('flex flex-wrap items-start gap-3 px-4 py-3', e.voided && 'opacity-55')}>
                    <div className="flex-1 min-w-[200px]">
                      <div className={clsx('text-[14px] font-semibold', e.voided && 'line-through')}>{entryTitle(e)}{e.discount > 0 && <span className="text-ink-3 font-normal"> · {inr(e.discount)} discount on {inr(e.list)}</span>}</div>
                      <div className="text-[12.5px] text-ink-3">
                        {e.from ? `${fmtDate(e.from)} – ${fmtDate(e.to)}` : `Ends ${fmtDate(e.to)}`}
                        {e.kind === 'payment' && ` · ${methodLabel(e.method)}${e.reference ? ' ' + e.reference : ''} · paid ${fmtDate(e.paidOn)}`}
                        {e.receiptNo && ` · ${e.receiptNo}`}
                      </div>
                      {e.note && <div className="text-[12.5px] text-ink-2 italic mt-0.5">{e.note}</div>}
                      {e.voided && <div className="text-[12.5px] text-bad-ink mt-0.5">Cancelled{e.voidedReason ? `: ${e.voidedReason}` : ''}</div>}
                    </div>
                    <div className="flex gap-1">
                      {e.receiptNo && !e.voided && receiptClinic && <Button size="sm" onClick={() => printReceipt(e, receiptClinic, payee)}><Printer size={15} />Receipt</Button>}
                      {!e.voided && <Button size="sm" variant="ghost" title="Cancel this entry" onClick={() => setVoiding(e)}><Ban size={15} /></Button>}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
      {d && act && <EntryDialog kind={act} plan={d.plan} clinicId={id} clinicName={d.clinic.name} onClose={() => setAct(null)}
        onDone={(r, entry) => {
          setAct(null); changed()
          toast(r.receiptNo ? `Payment recorded · receipt ${r.receiptNo}` : act === 'adjust' ? 'End date changed' : 'Plan extended')
          if (r.receiptNo && entry && receiptClinic) printReceipt({ ...entry, receiptNo: r.receiptNo }, receiptClinic, payee)
        }} />}
      {voiding && <VoidDialog entry={voiding} onClose={() => setVoiding(null)} onDone={() => { setVoiding(null); changed(); toast('Entry cancelled') }} />}
    </Modal>
  )
}

function Covers({ months, days, setMonths, setDays }: { months: number; days: string; setMonths: (n: number) => void; setDays: (s: string) => void }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-[12.5px] font-semibold text-ink-2">Covers</span>
      <div className="flex flex-wrap gap-2 items-center">
        {[1, 3, 6, 12].map((m) => <Chip key={m} on={months === m} onClick={() => { setMonths(m); setDays('') }}>{m} month{m > 1 ? 's' : ''}</Chip>)}
        <Chip on={months === 0} onClick={() => { setMonths(0); if (!days) setDays('15') }}>Days</Chip>
        {months === 0 && <Input aria-label="Number of days" value={days} onChange={(e) => setDays(e.target.value.replace(/\D/g, '').slice(0, 4))} inputMode="numeric" className="!h-10 w-24" />}
      </div>
    </div>
  )
}

function EntryDialog({ kind, plan, clinicId, clinicName, onClose, onDone }: {
  kind: 'payment' | 'extension' | 'adjust'; plan: PlanSummary; clinicId: string; clinicName: string; onClose: () => void
  onDone: (r: { receiptNo: string | null }, entry?: PlanEntry) => void
}) {
  const [months, setMonths] = useState(1)
  const [days, setDays] = useState('')
  const [start, setStart] = useState(nextStart(plan))
  const [until, setUntil] = useState(plan.validUntil ?? todayIst())
  const [price, setPrice] = useState('')
  const [disc, setDisc] = useState('')
  const [discMode, setDiscMode] = useState<'rs' | 'pct'>('rs')
  const [method, setMethod] = useState('upi')
  const [ref, setRef] = useState('')
  const [paidOn, setPaidOn] = useState(todayIst())
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const listRs = Number(price) || 0
  const discRs = discMode === 'pct' ? Math.round(listRs * Math.min(100, Number(disc) || 0)) / 100 : Number(disc) || 0
  const received = Math.max(0, listRs - discRs)
  const nDays = Number(days) || 0
  const end = months > 0 ? monthsEndIso(start, months) : nDays > 0 ? addDaysIso(start, nDays - 1) : null

  const submit = async (e: FormEvent) => {
    e.preventDefault(); setErr(null)
    if (kind === 'payment' && !(listRs > 0) && discRs === 0) { setErr('Enter the price. For a free month, use Extend free.'); return }
    if (kind === 'payment' && discRs > listRs) { setErr('The discount is more than the price.'); return }
    if (kind !== 'adjust' && !end) { setErr('Choose how long it covers.'); return }
    setBusy(true)
    const body: Record<string, unknown> = kind === 'adjust' ? { kind, until, note } : {
      kind, months: months || undefined, days: months ? undefined : nDays, startOn: start !== nextStart(plan) ? start : undefined, note,
      ...(kind === 'payment' ? { list: listRs, discount: discRs, method, reference: ref, paidOn } : {}),
    }
    try {
      const r = await api<{ receiptNo: string | null; id: string }>(`admin/clinics/${clinicId}/entries`, { method: 'POST', body })
      const entry: PlanEntry | undefined = kind === 'payment' ? { id: r.id, kind: 'payment', from: start, to: end!, list: listRs, discount: discRs, amount: received, method, reference: ref || null, paidOn, receiptNo: r.receiptNo, createdAt: '' } : undefined
      onDone(r, entry)
    } catch (x) { setErr(errMsg(x)); setBusy(false) }
  }

  const title = kind === 'payment' ? `Record payment · ${clinicName}` : kind === 'extension' ? `Extend free · ${clinicName}` : `Change end date · ${clinicName}`
  return (
    <Modal open onClose={onClose} title={title}
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" type="submit" form="entry-form" disabled={busy}>{kind === 'payment' ? `Record ${inr(received)}` : kind === 'extension' ? 'Extend plan' : 'Save end date'}</Button></>}>
      <form id="entry-form" onSubmit={submit} className="flex flex-col gap-4">
        {kind === 'adjust' ? (
          <>
            <Field label="Plan ends on" hint={`Now ${plan.validUntil ? fmtDate(plan.validUntil) : 'not set'}. Use this to correct a mistake or end a plan early.`}><Input type="date" value={until} onChange={(e) => setUntil(e.target.value)} /></Field>
          </>
        ) : (
          <>
            <Covers months={months} days={days} setMonths={setMonths} setDays={setDays} />
            <div className="grid sm:grid-cols-2 gap-4 items-end">
              <Field label="Starts on" hint={plan.validUntil && plan.validUntil >= todayIst() ? 'The day after the current plan ends.' : 'Today, as the plan has ended.'}><Input type="date" value={start} onChange={(e) => e.target.value && setStart(e.target.value)} /></Field>
              <div className="rounded-[14px] bg-accent/[.07] text-[13.5px] px-3.5 py-3 text-ink-2">{end ? <>Runs <b className="text-ink">{fmtDate(start)} – {fmtDate(end)}</b></> : 'Choose the length'}</div>
            </div>
          </>
        )}

        {kind === 'payment' && (
          <>
            <div className="grid sm:grid-cols-3 gap-4 items-end">
              <Field label="Price (₹)"><Input value={price} onChange={(e) => setPrice(e.target.value.replace(/[^\d.]/g, '').slice(0, 9))} inputMode="decimal" placeholder="799" /></Field>
              <div className="flex flex-col gap-1.5">
                <span className="text-[12.5px] font-semibold text-ink-2 flex items-center justify-between">Discount <Segmented value={discMode} onChange={setDiscMode} options={[{ value: 'rs', label: '₹' }, { value: 'pct', label: '%' }]} /></span>
                <Input aria-label="Discount" value={disc} onChange={(e) => setDisc(e.target.value.replace(/[^\d.]/g, '').slice(0, 9))} inputMode="decimal" placeholder="0" />
              </div>
              <div className="rounded-[14px] border border-line px-3.5 h-12 flex items-center justify-between"><span className="text-[12.5px] text-ink-3">Received</span><b className="text-[16px]">{inr(received)}</b></div>
            </div>
            <div className="flex flex-col gap-1.5">
              <span className="text-[12.5px] font-semibold text-ink-2">Paid by</span>
              <div className="flex flex-wrap gap-2">{METHODS.map(([k, l]) => <Chip key={k} on={method === k} onClick={() => setMethod(k)}>{l}</Chip>)}</div>
            </div>
            <div className="grid sm:grid-cols-2 gap-4">
              <Field label={method === 'cheque' ? 'Cheque number' : method === 'upi' ? 'UPI reference (optional)' : 'Reference (optional)'}><Input value={ref} onChange={(e) => setRef(e.target.value.slice(0, 80))} /></Field>
              <Field label="Paid on"><Input type="date" value={paidOn} onChange={(e) => setPaidOn(e.target.value)} /></Field>
            </div>
          </>
        )}
        <Field label="Note for you" hint="Only you see this, never the clinic."><Input value={note} onChange={(e) => setNote(e.target.value.slice(0, 400))} placeholder={kind === 'extension' ? 'e.g. Pilot extended to collect feedback' : kind === 'payment' ? 'e.g. Launch offer, 20% off' : ''} /></Field>
        {err && <p role="alert" className="text-[13px] text-bad-ink">{err}</p>}
      </form>
    </Modal>
  )
}

function VoidDialog({ entry, onClose, onDone }: { entry: PlanEntry; onClose: () => void; onDone: () => void }) {
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const toast = useApp((s) => s.toast)
  const go = async () => {
    setBusy(true)
    try { await api(`admin/entries/${entry.id}/void`, { method: 'POST', body: { reason } }); onDone() } catch (e) { toast(errMsg(e), 'info'); setBusy(false) }
  }
  return (
    <Modal open onClose={onClose} title="Cancel this entry?" footer={<><Button onClick={onClose}>Keep it</Button><Button variant="danger" disabled={busy} onClick={() => void go()}>Cancel entry</Button></>}>
      <div className="flex flex-col gap-3 text-[14px] text-ink-2">
        <p><b className="text-ink">{entryTitle(entry)}</b>, {entry.from ? `${fmtDate(entry.from)} – ${fmtDate(entry.to)}` : `ending ${fmtDate(entry.to)}`}. It stays in the history, struck through, and the plan goes back to the end date of the entry before it.</p>
        {entry.receiptNo && <p>Its receipt number {entry.receiptNo} is not reused.</p>}
        <Field label="Reason (optional)"><Input value={reason} onChange={(e) => setReason(e.target.value.slice(0, 200))} placeholder="e.g. Entered twice by mistake" /></Field>
      </div>
    </Modal>
  )
}

function TypeBadge({ type, size = 42 }: { type: ClinicTypeKey; size?: number }) {
  const t = CLINIC_TYPES[type] ?? CLINIC_TYPES.physio
  return <span className="rounded-[14px] flex items-center justify-center flex-none" style={{ width: size, height: size, background: `rgb(${t.accent} / .12)`, color: `rgb(${t.accent})` }} title={t.label}><TypeIcon type={type in CLINIC_TYPES ? type : 'physio'} size={size * 0.48} /></span>
}

/** Only the admin can change a clinic's type: it changes the visit screen, colours and words for everyone there. */
function ClinicTypeControl({ id, type, onChanged }: { id: string; type: ClinicTypeKey; onChanged: () => void }) {
  const toast = useApp((s) => s.toast)
  const [v, setV] = useState<ClinicTypeKey>(type)
  const [busy, setBusy] = useState(false)
  const t = CLINIC_TYPES[v] ?? CLINIC_TYPES.physio
  const save = async () => {
    setBusy(true)
    try { await api(`admin/clinics/${id}/type`, { method: 'PUT', body: { type: v } }); toast(`Clinic type changed to ${t.label}`); onChanged() } catch (e) { toast(errMsg(e), 'info') } finally { setBusy(false) }
  }
  return (
    <div className="rounded-[18px] border border-line p-4 flex flex-wrap items-center gap-3">
      <TypeBadge type={v} size={40} />
      <div className="flex-1 min-w-[200px]">
        <div className="text-[12.5px] font-semibold text-ink-2">Clinic type</div>
        <div className="text-[12.5px] text-ink-3">{v !== type ? 'Changes the visit screen, colours and words for everyone at this clinic. Patients and records stay.' : t.ready ? 'Fully built.' : 'Early version.'}</div>
      </div>
      <Select aria-label="Clinic type" value={v} onChange={(e) => setV(e.target.value as ClinicTypeKey)} className="!w-auto">{TYPE_ORDER.map((k) => <option key={k} value={k}>{CLINIC_TYPES[k].label}{CLINIC_TYPES[k].ready ? '' : ' (early version)'}</option>)}</Select>
      {v !== type && <Button variant="primary" size="sm" disabled={busy} onClick={() => void save()}>Change type</Button>}
    </div>
  )
}

// ---------------------------------------------------------------- new clinic, settings

function TempPassword({ email, temp, name, clinic }: { email: string; temp: string; name: string; clinic: string }) {
  const toast = useApp((s) => s.toast)
  const msg = `Hello ${name}, your Sahaj login for ${clinic}:\n${location.origin}\nEmail: ${email}\nTemporary password: ${temp}\nYou'll choose your own password when you sign in.`
  return (
    <div className="rounded-[16px] border border-accent/40 bg-accent/[.06] p-4 flex flex-col gap-2">
      <div className="text-[13px] text-ink-2">Temporary password for <b className="text-ink">{email}</b>. It is shown only now; they choose their own at first sign-in.</div>
      <div className="font-mono text-[18px] font-semibold tracking-wide">{temp}</div>
      <Button size="sm" className="self-start" onClick={() => { void navigator.clipboard?.writeText(msg); toast('Login message copied') }}><Copy size={15} />Copy message to send</Button>
    </div>
  )
}

function NewClinicDialog({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: () => void }) {
  const [f, setF] = useState({ clinicName: '', doctor: '', email: '', city: '', phone: '', trialDays: '30', type: 'physio' as ClinicTypeKey })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [done, setDone] = useState<{ email: string; temp: string } | null>(null)
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  const close = () => { onClose(); setTimeout(() => { setDone(null); setErr(null); setF({ clinicName: '', doctor: '', email: '', city: '', phone: '', trialDays: '30', type: 'physio' }) }, 300) }
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setErr(null); setBusy(true)
    try {
      const r = await api<{ email: string; tempPassword: string }>('admin/clinics', { method: 'POST', body: { ...f, trialDays: Number(f.trialDays) || 0 } })
      setDone({ email: r.email, temp: r.tempPassword }); onCreated()
    } catch (x) { setErr(errMsg(x)) } finally { setBusy(false) }
  }
  return (
    <Modal open={open} onClose={close} title={done ? 'Clinic created' : 'New clinic'}
      footer={done ? <Button variant="primary" onClick={close}>Done</Button> : <><Button onClick={close}>Cancel</Button><Button variant="primary" type="submit" form="new-clinic" disabled={busy}>Create clinic and login</Button></>}>
      {done ? <TempPassword email={done.email} temp={done.temp} name={withDr(f.doctor)} clinic={f.clinicName} /> : (
        <form id="new-clinic" onSubmit={submit} className="grid sm:grid-cols-2 gap-4">
          <Field label="Clinic name"><Input value={f.clinicName} onChange={set('clinicName')} required /></Field>
          <Field label="Clinic type" hint={CLINIC_TYPES[f.type].ready ? 'Fully built.' : 'Early version: general visit screen with complaints, diagnosis, medicines and a printed prescription.'}>
            <Select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value as ClinicTypeKey })}>{TYPE_ORDER.map((k) => <option key={k} value={k}>{CLINIC_TYPES[k].label}{CLINIC_TYPES[k].ready ? '' : ' (early version)'}</option>)}</Select>
          </Field>
          <Field label="Doctor's name" hint="Dr. is added for you."><Input value={f.doctor} onChange={set('doctor')} required /></Field>
          <Field label="Login email" hint="Their username. It doesn't need to be a real inbox."><Input type="email" value={f.email} onChange={set('email')} required autoComplete="off" /></Field>
          <Field label="City"><Input value={f.city} onChange={set('city')} /></Field>
          <Field label="Phone"><Input value={f.phone} onChange={set('phone')} inputMode="tel" /></Field>
          <Field label="Free trial (days)" hint="0 for no trial."><Input value={f.trialDays} onChange={(e) => setF({ ...f, trialDays: e.target.value.replace(/\D/g, '').slice(0, 3) })} inputMode="numeric" /></Field>
          {err && <p role="alert" className="sm:col-span-2 text-[13px] text-bad-ink">{err}</p>}
        </form>
      )}
    </Modal>
  )
}

function PaymentSettings({ open, payee, onClose, onSaved }: { open: boolean; payee: Payee; onClose: () => void; onSaved: (p: Payee) => void }) {
  const [f, setF] = useState<Payee>(payee)
  const [err, setErr] = useState<string | null>(null)
  const set = (k: keyof Payee) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  const link = upiLink(f, 'Sahaj test')
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setErr(null)
    try { await api('admin/settings', { method: 'PUT', body: f }); onSaved(f); onClose() } catch (x) { setErr(errMsg(x)) }
  }
  return (
    <Modal open={open} onClose={onClose} title="Payment settings" wide
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" type="submit" form="pay-settings">Save</Button></>}>
      <form id="pay-settings" onSubmit={submit} className="flex flex-col gap-4">
        <p className="text-[13.5px] text-ink-2">Clinics see these when they renew, and they are printed on every receipt.</p>
        <div className="flex flex-wrap gap-5 items-start">
          <div className="flex-1 min-w-[260px] grid sm:grid-cols-2 gap-4">
            <Field label="Name on receipts"><Input value={f.name ?? ''} onChange={set('name')} placeholder="Manish Verma" /></Field>
            <Field label="UPI ID"><Input value={f.upi ?? ''} onChange={set('upi')} placeholder="name@okhdfcbank" autoCapitalize="off" /></Field>
            <Field label="WhatsApp number"><Input value={f.phone ?? ''} onChange={set('phone')} inputMode="tel" /></Field>
            <Field label="Email"><Input value={f.email ?? ''} onChange={set('email')} type="email" /></Field>
            <Field label="Address (optional)"><Input value={f.address ?? ''} onChange={set('address')} /></Field>
            <Field label="GSTIN (optional)" hint="Only if you are GST-registered."><Input value={f.gstin ?? ''} onChange={set('gstin')} /></Field>
          </div>
          {link && <div className="flex flex-col items-center gap-2"><UpiQr link={link} size={150} /><span className="text-[12px] text-ink-3">Scan to test</span></div>}
        </div>
        {err && <p role="alert" className="text-[13px] text-bad-ink">{err}</p>}
      </form>
    </Modal>
  )
}


