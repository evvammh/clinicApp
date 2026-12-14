// The clinic's side of subscriptions: banner, renew pop-up, and Settings › Subscription.
import clsx from 'clsx'
import { AlertTriangle, CalendarClock, Copy, Lock, MessageCircle, Printer, Receipt, Sparkles } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { entryTitle, fmtDate, inr, methodLabel, planLine, printReceipt, qrSvg, stateLabel, STATE_TONE, upiLink, type PlanEntry, type PlanSummary, type Payee, type ReceiptClinic } from '../lib/plans'
import { useApp, useRole } from '../lib/store'
import { openWhatsApp } from '../lib/util'
import { Badge, Button, Card, CardTitle, Modal } from './ui'

interface SubData { plan: PlanSummary; entries: PlanEntry[]; payee: Payee; clinic: ReceiptClinic }

function useSubscription(enabled: boolean) {
  const [data, setData] = useState<SubData | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    if (!enabled) return
    api<SubData>('subscription').then((d) => { setData(d); useApp.setState({ plan: d.plan }) }).catch((e) => setError(e instanceof Error ? e.message : 'Could not load'))
  }, [enabled])
  return { data, error }
}

export function UpiQr({ link, size = 168 }: { link: string; size?: number }) {
  const [svg, setSvg] = useState('')
  useEffect(() => { void qrSvg(link).then(setSvg) }, [link])
  return <div role="img" aria-label="UPI QR code" className="rounded-[14px] bg-white p-2 border border-line flex-none" style={{ width: size, height: size }} dangerouslySetInnerHTML={{ __html: svg }} />
}

/** How to pay: QR, UPI ID, and a WhatsApp message to Sahaj once paid. */
function HowToPay({ payee, clinicName }: { payee: Payee; clinicName: string }) {
  const toast = useApp((s) => s.toast)
  const link = upiLink(payee, `Sahaj - ${clinicName}`)
  if (!payee.upi && !payee.phone) return <p className="text-[13.5px] text-ink-2">To renew, please contact the Sahaj team.</p>
  return (
    <div className="flex flex-wrap items-center gap-4">
      {link && <UpiQr link={link} />}
      <div className="flex-1 min-w-[200px] flex flex-col gap-2 text-[13.5px] text-ink-2">
        <p>Scan with any UPI app (GPay, PhonePe, Paytm), or pay by cash or bank transfer.{payee.phone ? ' Then send the payment reference on WhatsApp.' : ''}</p>
        {payee.upi && <button type="button" onClick={() => { void navigator.clipboard?.writeText(payee.upi!); toast('UPI ID copied') }} className="self-start inline-flex items-center gap-2 h-9 px-3 rounded-[11px] border border-line-2 font-mono text-[13px] text-ink hover:bg-ink/[.04]"><Copy size={14} />{payee.upi}</button>}
        {payee.phone && <Button size="sm" className="self-start" onClick={() => openWhatsApp(payee.phone!, `Hello, I have paid for Sahaj for ${clinicName}. Payment reference: `)}><MessageCircle size={15} />Message {payee.name || 'Sahaj'} on WhatsApp</Button>}
        <p className="text-[12.5px] text-ink-3">Your plan is extended as soon as the payment is recorded, and the receipt appears under Settings › Subscription.</p>
      </div>
    </div>
  )
}

export function PlanBanner() {
  const { mode, plan, clinic, setRenew, go } = useApp()
  const { owner } = useRole()
  if (mode !== 'app' || !plan || plan.state === 'none') return null
  if (plan.state === 'active' && (!owner || (plan.daysLeft ?? 99) > 7)) return null
  const ro = plan.state === 'readonly'
  const text = plan.state === 'active'
    ? `${plan.trial ? 'Your free trial' : 'Your Sahaj plan'} ${plan.daysLeft === 0 ? 'ends today' : `ends in ${plan.daysLeft} day${plan.daysLeft === 1 ? '' : 's'}, on ${fmtDate(plan.validUntil)}`}.`
    : plan.state === 'grace'
      ? `${plan.trial ? 'Your free trial' : 'Your Sahaj plan'} ended on ${fmtDate(plan.validUntil)}. Everything still works until ${fmtDate(plan.graceEnds)}; after that the app becomes read-only.`
      : `Read-only: your plan ended on ${fmtDate(plan.validUntil)}. Patients can still be viewed and exported, but nothing new can be saved.`
  return (
    <div role="status" className={clsx('mb-4 flex flex-wrap items-center gap-3 rounded-[18px] border px-4 py-3',
      ro ? 'border-bad-ink/25 bg-bad-bg' : plan.state === 'grace' ? 'border-warn-ink/25 bg-warn-bg' : 'border-accent/30 bg-accent/[.06]')}>
      <span className={clsx('w-9 h-9 rounded-[12px] flex items-center justify-center flex-none', ro ? 'bg-bad-ink text-white' : plan.state === 'grace' ? 'bg-warn-ink text-white' : 'grad text-white')}>
        {ro ? <Lock size={16} /> : plan.state === 'grace' ? <AlertTriangle size={16} /> : <CalendarClock size={16} />}
      </span>
      <p className="flex-1 min-w-[220px] text-[13.5px] text-ink">{text}{!owner && ` Please ask ${clinic.doctor} to renew.`}</p>
      {owner && <div className="flex gap-2">
        <Button size="sm" variant={ro || plan.state === 'grace' ? 'primary' : 'secondary'} onClick={() => setRenew(true)}>Renew</Button>
        <Button size="sm" variant="ghost" onClick={() => { go('settings'); setTimeout(() => document.getElementById('set-plan')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 350) }}>See plan</Button>
      </div>}
    </div>
  )
}

export function RenewDialog() {
  const { renewOpen, setRenew, plan, clinic } = useApp()
  const { owner } = useRole()
  const { data } = useSubscription(renewOpen && owner)
  const ro = plan?.state === 'readonly'
  return (
    <Modal open={renewOpen} onClose={() => setRenew(false)} title={ro ? 'Your plan has ended' : 'Renew Sahaj'} footer={<Button onClick={() => setRenew(false)}>Close</Button>}>
      <div className="flex flex-col gap-4">
        {ro && <p className="text-[14px] text-ink-2">Sahaj is read-only until the plan is renewed. Your patients, sessions and bills are all safe; you can still open and export them.</p>}
        {owner ? (data ? <HowToPay payee={data.payee} clinicName={clinic.name} /> : <div className="h-40 shimmer rounded-[16px]" />)
          : <p className="text-[14px] text-ink-2">Only {clinic.doctor} can renew the plan. Please let them know.</p>}
      </div>
    </Modal>
  )
}

export function SubscriptionSettings() {
  const { data, error } = useSubscription(true)
  const clinicName = useApp((s) => s.clinic.name)
  return (
    <Card><div id="set-plan" className="scroll-mt-24" />
      <CardTitle sub="Your Sahaj plan, payments and receipts">Subscription</CardTitle>
      {error ? <p className="text-[13.5px] text-ink-3">{error}</p> : !data ? <div className="h-24 shimmer rounded-[16px]" /> : (
        <div className="flex flex-col gap-5">
          <div className="flex flex-wrap items-center gap-4 rounded-[18px] bg-ink/[.03] border border-line p-4">
            <span className="w-11 h-11 rounded-[14px] grad text-white flex items-center justify-center flex-none"><Sparkles size={19} /></span>
            <div className="flex-1 min-w-[200px]">
              <div className="flex items-center gap-2"><span className="text-[16px] font-semibold">{data.plan.state === 'none' ? 'No plan set yet' : data.plan.trial ? 'Free trial' : 'Sahaj plan'}</span><Badge tone={STATE_TONE[data.plan.state]}>{stateLabel(data.plan)}</Badge></div>
              <div className="text-[13px] text-ink-3 mt-0.5">{data.plan.validUntil ? `Valid till ${fmtDate(data.plan.validUntil)} · ${planLine(data.plan)}` : 'Everything is switched on.'}</div>
            </div>
          </div>

          <div>
            <div className="text-[12.5px] font-semibold text-ink-2 mb-2">History</div>
            {data.entries.length === 0 ? <p className="text-[13.5px] text-ink-3">No payments yet.</p> : (
              <ul className="flex flex-col divide-y divide-line border border-line rounded-[16px]">
                {data.entries.map((e) => (
                  <li key={e.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                    <span className="w-9 h-9 rounded-[11px] bg-accent/10 text-accent-ink flex items-center justify-center flex-none"><Receipt size={16} /></span>
                    <div className="flex-1 min-w-[180px]">
                      <div className="text-[14px] font-semibold">{entryTitle(e)}{e.kind === 'payment' && e.discount > 0 && <span className="text-ink-3 font-normal"> · {inr(e.discount)} off</span>}</div>
                      <div className="text-[12.5px] text-ink-3">{e.from ? `${fmtDate(e.from)} – ${fmtDate(e.to)}` : `Now ends ${fmtDate(e.to)}`}{e.kind === 'payment' && ` · ${methodLabel(e.method)} · paid ${fmtDate(e.paidOn)}`}</div>
                    </div>
                    {e.receiptNo && <Button size="sm" onClick={() => printReceipt(e, data.clinic, data.payee)}><Printer size={15} />Receipt</Button>}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div>
            <div className="text-[12.5px] font-semibold text-ink-2 mb-2">How to pay</div>
            <HowToPay payee={data.payee} clinicName={clinicName} />
          </div>
        </div>
      )}
    </Card>
  )
}

