import clsx from 'clsx'
import { BellRing, Check, CheckCheck, MessageCircle, RefreshCw, Send, TriangleAlert } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { addDays, iso, today } from '../lib/data'
import { useApp, useRole } from '../lib/store'
import { openWhatsApp } from '../lib/util'
import { Badge, Button, Card, CardTitle, Segmented, Switch } from './ui'

function time12(t: string) {
  const [h, m] = t.split(':').map(Number)
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
}

export function reminderText(first: string, clinic: string, dateIso: string, time: string, lang: 'en' | 'hi') {
  const d = new Date(dateIso + 'T12:00:00')
  if (lang === 'hi') {
    const ds = d.toLocaleDateString('hi-IN', { weekday: 'long', day: 'numeric', month: 'long' })
    return `नमस्ते ${first}, ${clinic} में कल (${ds}) ${time12(time)} बजे आपका फ़िज़ियोथेरेपी सेशन है। अगर न आ पाएँ तो कृपया बता दें।`
  }
  const ds = d.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })
  return `Hello ${first}, a reminder of your physiotherapy session at ${clinic} tomorrow, ${ds}, at ${time12(time)}. Please let us know if you can't make it.`
}

/** Today screen: tomorrow's appointments and whether each has been reminded. */
export function TomorrowReminders() {
  const { appointments, patients, reminders, clinic, markReminded, whatsapp } = useApp()
  const tomorrow = iso(addDays(today, 1))
  const list = appointments.filter((a) => a.date === tomorrow && a.status === 'booked').sort((a, b) => a.time.localeCompare(b.time))
  if (!list.length) return null
  const lang = clinic.reminders?.lang ?? clinic.sheetLang ?? 'hi'
  const auto = clinic.reminders?.enabled && whatsapp
  const left = list.filter((a) => !a.reminded && reminders[a.id]?.status !== 'sent').length
  return (
    <Card>
      <CardTitle sub={auto ? 'Sent automatically at 6 pm. Any not sent can be sent here.' : left ? `${left} still to remind` : 'Everyone has been reminded'}
        right={<span className="w-9 h-9 rounded-[12px] bg-accent/[.12] text-accent-ink flex items-center justify-center"><BellRing size={17} /></span>}>Tomorrow's reminders</CardTitle>
      <ul className="flex flex-col gap-1 -mx-2">
        {list.map((a) => {
          const p = patients.find((x) => x.id === a.patientId)
          if (!p) return null
          const sent = reminders[a.id]
          const done = sent?.status === 'sent' || !!a.reminded
          return (
            <li key={a.id} className="flex items-center gap-3 p-2 rounded-[14px] hover:bg-ink/[.03]">
              <span className="num text-[13px] font-semibold w-[62px] text-ink-2">{time12(a.time)}</span>
              <span className="flex-1 min-w-0 text-[13.5px] font-medium truncate">{p.name}</span>
              {done ? (
                <Badge tone="good">{sent?.status === 'sent' ? <><CheckCheck size={13} />Auto</> : <><Check size={13} />Sent</>}</Badge>
              ) : (
                <Button size="sm" onClick={() => { openWhatsApp(p.phone, reminderText(p.name.split(' ')[0], clinic.name, a.date, a.time, lang)); markReminded(a.id) }}>
                  {sent?.status === 'failed' ? <TriangleAlert size={14} className="text-warn-ink" /> : <MessageCircle size={14} />}Send
                </Button>
              )}
            </li>
          )
        })}
      </ul>
    </Card>
  )
}

interface Status { configured: boolean; template: string; tomorrow: number; lastRun: null | { at: string; sent: number; failed: number; waiting: number }; recent: { appointmentId: string; status: string; detail: string; sentAt: string }[] }

/** Settings: switch automatic reminders on, see whether WhatsApp is connected, run them now. */
export function ReminderSettings() {
  const { clinic, setClinic, toast } = useApp()
  const { owner } = useRole()
  const [st, setSt] = useState<Status | null>(null)
  const [busy, setBusy] = useState(false)
  const load = () => api<Status>('reminders').then(setSt).catch(() => setSt(null))
  useEffect(() => { if (owner) void load() }, [owner])
  if (!owner) return null
  const r = clinic.reminders ?? { enabled: false, lang: 'hi' as const }
  const run = async () => {
    setBusy(true)
    try { const res = await api<{ sent: number; failed: number }>('reminders/run', { method: 'POST' }); toast(`Sent ${res.sent} reminder${res.sent === 1 ? '' : 's'}${res.failed ? `, ${res.failed} failed` : ''}`); await load() }
    catch (e) { toast(e instanceof Error ? e.message : 'Could not send', 'info') }
    setBusy(false)
  }
  return (
    <Card>
      <div id="set-reminders" className="scroll-mt-24" />
      <CardTitle sub="The evening before each appointment" right={<Switch on={r.enabled} onChange={(v) => setClinic({ reminders: { ...r, enabled: v } })} label="Automatic reminders" />}>WhatsApp reminders</CardTitle>
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-[13px] font-semibold text-ink-2">Language</span>
          <Segmented value={r.lang} onChange={(v) => setClinic({ reminders: { ...r, lang: v } })} options={[{ value: 'hi', label: 'हिंदी' }, { value: 'en', label: 'English' }]} />
        </div>
        <div className="rounded-[16px] bg-ink/[.04] p-4 text-[13.5px] text-ink-2 leading-relaxed">
          {reminderText('Meena', clinic.name, iso(addDays(today, 1)), '10:30', r.lang)}
        </div>
        {st && !st.configured && (
          <div className="rounded-[16px] border border-dashed border-line-2 p-4 text-[13.5px] text-ink-2">
            <div className="font-semibold text-ink mb-1">WhatsApp Business is not connected yet</div>
            Automatic sending needs a WhatsApp Business account from Meta, which your Sahaj contact sets up once. Until then, tomorrow's reminders appear on the Today screen with a one-tap <b>Send</b> button.
            {st.tomorrow > 0 && <div className="mt-2 text-ink-3">{st.tomorrow} reminder{st.tomorrow === 1 ? '' : 's'} due for tomorrow.</div>}
          </div>
        )}
        {st?.configured && (
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-3 text-[13.5px]">
              <Badge tone="good"><Check size={13} />Connected</Badge>
              <span className="text-ink-3">{st.lastRun ? `Last run ${new Date(st.lastRun.at.replace(' ', 'T') + 'Z').toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}: ${st.lastRun.sent} sent${st.lastRun.failed ? `, ${st.lastRun.failed} failed` : ''}` : 'Not run yet'}</span>
              <span className="text-ink-3">· {st.tomorrow} due for tomorrow</span>
            </div>
            <div className="flex gap-2">
              <Button size="sm" onClick={run} disabled={busy || !r.enabled || st.tomorrow === 0}>{busy ? <RefreshCw size={14} className="animate-spin" /> : <Send size={14} />}Send tomorrow's now</Button>
              <Button size="sm" variant="ghost" onClick={() => void load()}><RefreshCw size={14} />Refresh</Button>
            </div>
            {st.recent.some((x) => x.status === 'failed') && (
              <ul className="text-[12.5px] text-bad-ink flex flex-col gap-1">{st.recent.filter((x) => x.status === 'failed').slice(0, 3).map((x) => <li key={x.appointmentId} className={clsx('truncate')}>Failed: {x.detail}</li>)}</ul>
            )}
          </div>
        )}
      </div>
    </Card>
  )
}
