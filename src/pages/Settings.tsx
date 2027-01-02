import { CheckinSettings } from '../components/Checkin'
import clsx from 'clsx'
import { Check, Plus, RotateCcw, ShieldCheck, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { TypeIcon } from '../components/Art'
import { SignatureQrSettings } from '../components/ClinicImages'
import { Avatar, Badge, Button, Card, CardTitle, Field, Input, Segmented, Switch } from '../components/ui'
import { CLINIC_TYPES, STAFF, TYPE_ORDER, rupees, uidLite, type Pkg } from '../lib/data'
import { useApp, useRole } from '../lib/store'
import { AccountSettings, TeamSettings } from '../components/Team'
import { ReminderSettings } from '../components/Reminders'
import { SubscriptionSettings } from '../components/Plan'
import { DentalPrices } from '../components/Dental'
import { onPhone, setWaTarget, waTarget, withDr, type WaTarget } from '../lib/util'
import { InstallSettings } from '../components/Install'

const SECTIONS = [['clinic', 'Clinic'], ['plan', 'Subscription'], ['type', 'Clinic type'], ['packages', 'Packages and fees'], ['checkin', 'QR check-in'], ['install', 'Sahaj icon'], ['whatsapp', 'WhatsApp'], ['hours', 'Working hours'], ['team', 'Team'], ['reminders', 'Reminders'], ['ai', 'AI plugins'], ['account', 'Your account'], ['privacy', 'Privacy and data']] as const

export function Settings() {
  const { clinic, setClinic, setType, aiPlugins, setPlugin, ai, toggleAi, toast, mode, packages: pkgs, setPackages, fee, setFee, signOut, user } = useApp()
  const setPkgs = (p: Pkg[]) => setPackages(p)
  const real = mode === 'app'
  const [hours, setHours] = useState(DAYS.map((d, i) => ({ d, on: i < 6, a: '09:00', b: '13:00', c: '16:00', e: '20:00' })))
  const ct = CLINIC_TYPES[clinic.type]
  const jump = (id: string) => document.getElementById('set-' + id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  const { owner } = useRole()

  // Staff see only their own account
  if (real && !owner) return (
    <div className="flex flex-col gap-5 max-w-[860px]">
      <div><h1 className="text-[34px] sm:text-[42px] font-bold tracking-[-0.045em] leading-none pt-2">Settings</h1><p className="text-[13.5px] text-ink-3 mt-2">Clinic settings are managed by {clinic.doctor}.</p></div>
      <AccountSettings />
    </div>
  )

  return (
    <div className="flex flex-col gap-5">
      <div><h1 className="text-[34px] sm:text-[42px] font-bold tracking-[-0.045em] leading-none pt-2">Settings</h1><p className="text-[13.5px] text-ink-3">Changes save as you go</p></div>
      <div className="grid lg:grid-cols-[200px_minmax(0,1fr)] gap-6 items-start">
        <nav className="lg:sticky lg:top-24 flex lg:flex-col gap-1.5 lg:gap-1 overflow-x-auto scroll-thin -mx-1 px-1 pb-1 [&>*]:shrink-0" aria-label="Settings sections">
          {SECTIONS.filter(([id]) => (real || (id !== 'reminders' && id !== 'account' && id !== 'plan' && id !== 'checkin')) && !(id === 'whatsapp' && onPhone())).map(([id, l]) => <button key={id} type="button" onClick={() => jump(id)} className="h-9 lg:h-10 px-3.5 lg:px-3 rounded-full lg:rounded-[10px] border border-line-2 lg:border-0 bg-surface lg:bg-transparent text-[13.5px] lg:text-[14px] font-medium text-ink-2 hover:bg-ink/[.04] text-left whitespace-nowrap">{l}</button>)}
        </nav>
        <div className="flex flex-col gap-5 max-w-[860px]">
          <Card><div id="set-clinic" className="scroll-mt-24" />
            <CardTitle sub="Printed on sheets, bills and WhatsApp messages">Clinic</CardTitle>
            <form className="grid sm:grid-cols-2 gap-4" onSubmit={(e) => e.preventDefault()}>
              <Field label="Clinic name"><Input value={clinic.name} onChange={(e) => setClinic({ name: e.target.value })} /></Field>
              <Field label="Doctor's name" hint="Shown with Dr. everywhere."><Input value={clinic.doctor} onChange={(e) => setClinic({ doctor: e.target.value })} onBlur={(e) => setClinic({ doctor: withDr(e.target.value) })} /></Field>
              <Field label="City"><Input value={clinic.city} onChange={(e) => setClinic({ city: e.target.value })} /></Field>
              <Field label="Phone"><Input value={clinic.phone} onChange={(e) => setClinic({ phone: e.target.value })} /></Field>
              <Field label="Registration number"><Input value={clinic.reg} onChange={(e) => setClinic({ reg: e.target.value })} /></Field>
              <Field label="Qualifications" hint={`Printed on ${clinic.type === 'physio' ? 'exercise sheets' : 'prescriptions'}, e.g. ${CLINIC_TYPES[clinic.type].quals}.`}><Input value={clinic.quals ?? ''} onChange={(e) => setClinic({ quals: e.target.value })} /></Field>
              <Field label="Address" hint="Printed on exercise sheets and bills."><Input value={clinic.address ?? ''} onChange={(e) => setClinic({ address: e.target.value })} /></Field>
              <Field label="Doctors and hospitals that refer to you" hint="Separate with commas. Offered when adding a patient."><Input value={(clinic.referrers ?? []).join(', ')} onChange={(e) => setClinic({ referrers: e.target.value.split(',').map((x) => x.trimStart()).filter((x, i, arr) => x || i === arr.length - 1) })} /></Field>
              <div className="flex flex-col gap-1.5"><span className="text-[12.5px] font-semibold text-ink-2">Exercise sheet language</span>
                <Segmented size="md" value={clinic.sheetLang ?? 'en'} onChange={(v) => { setClinic({ sheetLang: v }); useApp.getState().setLang(v) }} options={[{ value: 'en', label: 'English' }, { value: 'hi', label: 'हिंदी' }]} /></div>
              <Field label="ABDM facility ID (HFR)" hint="Needed to share records with ABHA. We'll help you get one."><Input placeholder="IN2910000123" /></Field>
            </form>
          </Card>

          <SignatureQrSettings />

          {real && <SubscriptionSettings />}

          <CheckinSettings />

          <Card><div id="set-type" className="scroll-mt-24" />
            <CardTitle sub={real ? 'Set up for your clinic by the Sahaj team' : 'Changes the screens, words, colours and suggestions'}>Clinic type</CardTitle>
            {real ? (
              <div className="flex flex-wrap items-center gap-3 p-3 rounded-[16px] border-2" style={{ borderColor: `rgb(${ct.accent})` }}>
                <span className="w-10 h-10 rounded-[16px] flex items-center justify-center" style={{ background: `rgb(${ct.accent} / .1)`, color: `rgb(${ct.accent})` }}><TypeIcon type={clinic.type} size={20} /></span>
                <span className="flex-1 min-w-[180px]"><span className="block text-[14px] font-semibold">{ct.label}</span><span className="block text-[12px] text-ink-3">{ct.ready ? ct.blurb : 'Visits with complaints, diagnosis, medicines, investigations and prescriptions.'}</span></span>
                <span className="text-[12.5px] text-ink-3">To change it, contact the Sahaj team.</span>
              </div>
            ) : (
            <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-2">
              {TYPE_ORDER.map((k) => {
                const t = CLINIC_TYPES[k]; const on = clinic.type === k
                return (
                  <button key={k} type="button" aria-pressed={on} onClick={() => { setType(k); toast(`Switched to ${t.label}`) }}
                    className={clsx('flex items-center gap-3 p-3 rounded-[16px] border-2 text-left', on ? '' : 'border-line hover:border-line-2')} style={on ? { borderColor: `rgb(${t.accent})` } : undefined}>
                    <span className="w-10 h-10 rounded-[16px] flex items-center justify-center" style={{ background: `rgb(${t.accent} / .1)`, color: `rgb(${t.accent})` }}><TypeIcon type={k} size={20} /></span>
                    <span className="flex-1"><span className="block text-[14px] font-semibold">{t.label}</span><span className="block text-[12px] text-ink-3">{t.ready ? 'Fully built' : 'Preview'}</span></span>
                    {on && <Check size={18} style={{ color: `rgb(${t.accent})` }} />}
                  </button>
                )
              })}
            </div>
            )}
          </Card>

          {clinic.type === 'dental' && (
            <Card><div id="set-prices" className="scroll-mt-24" />
              <CardTitle sub="Used when you add a treatment to a plan; each plan's price can still be changed">Treatment prices</CardTitle>
              <DentalPrices />
            </Card>
          )}

          <Card><div id="set-packages" className="scroll-mt-24" />
            <CardTitle sub={clinic.type === 'physio' ? 'Prepaid bundles patients can buy' : `Consultation fee ${rupees(fee)}`} right={clinic.type === 'physio' && <Button size="sm" onClick={() => setPkgs([...pkgs, { id: uidLite(), name: 'New package', sessions: 8, price: 4000, validityDays: 30 }])}><Plus size={15} />Add</Button>}>Packages and fees</CardTitle>
            <div className="grid sm:grid-cols-2 gap-4 mb-4">
              <Field label={clinic.type === 'physio' ? 'Single session fee (₹)' : 'Consultation fee (₹)'} hint="Charged when a patient has no package."><Input value={fee} onChange={(e) => setFee(Number(e.target.value.replace(/\D/g, '')) || 0)} inputMode="numeric" /></Field>
            </div>
            {clinic.type === 'physio' && (
              <ul className="border border-line rounded-[16px] divide-y divide-line">
                {pkgs.map((p, i) => (
                  <li key={p.id} className="p-3 grid grid-cols-2 sm:grid-cols-[minmax(0,1fr)_90px_110px_90px_40px] gap-2 items-end">
                    <Field label="Name"><Input value={p.name} onChange={(e) => setPkgs(pkgs.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} /></Field>
                    <Field label="Sessions"><Input inputMode="numeric" value={p.sessions} onChange={(e) => setPkgs(pkgs.map((x, j) => (j === i ? { ...x, sessions: Number(e.target.value) || 0 } : x)))} /></Field>
                    <Field label="Price (₹)"><Input inputMode="numeric" value={p.price} onChange={(e) => setPkgs(pkgs.map((x, j) => (j === i ? { ...x, price: Number(e.target.value) || 0 } : x)))} /></Field>
                    <Field label="Valid days"><Input inputMode="numeric" value={p.validityDays} onChange={(e) => setPkgs(pkgs.map((x, j) => (j === i ? { ...x, validityDays: Number(e.target.value) || 0 } : x)))} /></Field>
                    <button type="button" aria-label={`Remove ${p.name}`} onClick={() => setPkgs(pkgs.filter((_, j) => j !== i))} className="h-11 w-10 rounded-lg text-ink-3 hover:bg-bad-bg hover:text-bad-ink flex items-center justify-center"><Trash2 size={16} /></button>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <InstallSettings />
          <WhatsAppSetting />

          <Card><div id="set-hours" className="scroll-mt-24" />
            <CardTitle sub="Booking only offers these times">Working hours</CardTitle>
            <ul className="flex flex-col divide-y divide-line">
              {hours.map((h, i) => (
                <li key={h.d} className="flex flex-wrap items-center gap-3 py-2.5">
                  <span className="w-12 text-[14px] font-medium">{h.d}</span>
                  <Switch on={h.on} onChange={(v) => setHours(hours.map((x, j) => (j === i ? { ...x, on: v } : x)))} label={`Open on ${h.d}`} />
                  {h.on ? <span className="text-[13.5px] text-ink-2 num">{h.a}–{h.b} · {h.c}–{h.e}</span> : <span className="text-[13.5px] text-ink-3">Closed</span>}
                </li>
              ))}
            </ul>
          </Card>

          {real ? <TeamSettings /> : (
          <Card><div id="set-team" className="scroll-mt-24" />
            <CardTitle sub="Each person sees only what their role needs" right={<Button size="sm" onClick={() => toast(real ? 'Ask your Sahaj contact to add a colleague for now' : 'Invite sent on WhatsApp')}><Plus size={15} />Invite</Button>}>Team</CardTitle>
            <ul className="flex flex-col divide-y divide-line">
              {STAFF.map((s, i) => (
                <li key={s.name} className="flex items-center gap-3 py-3"><Avatar name={i === 0 ? clinic.doctor : s.name} size={38} />
                  <div className="flex-1"><div className="text-[14px] font-semibold">{i === 0 ? clinic.doctor : s.name}</div><div className="text-[12.5px] text-ink-3">{s.role}</div></div>
                  {i === 0 ? <Badge tone="accent">Owner</Badge> : <Badge>Active</Badge>}
                </li>
              ))}
            </ul>
          </Card>
          )}
          {real && <ReminderSettings />}

          <Card><div id="set-ai" className="scroll-mt-24" />
            <CardTitle sub="Off means off: no data goes to any AI service" right={<Switch on={ai} onChange={toggleAi} label="AI plugins" />}>AI plugins</CardTitle>
            <ul className={clsx('flex flex-col divide-y divide-line', !ai && 'opacity-50 pointer-events-none')}>
              {([
                ['dictation', 'Dictation', 'Speak in Hindi, English or both; the form fills itself'],
                ['progression', clinic.type === 'physio' ? 'Exercise progression' : 'Prescription suggestions', 'Suggests a next step; you accept or ignore it'],
                ['summary', 'Progress summaries', 'Writes a short summary for referral letters'],
                ['translate', 'Hindi handouts', 'Translates the patient sheet'],
              ] as const).map(([k, t, s]) => (
                <li key={k} className="flex items-center gap-3 py-3"><div className="flex-1"><div className="text-[14px] font-medium">{t}</div><div className="text-[12.5px] text-ink-3">{s}</div></div>
                  <Switch on={aiPlugins[k]} onChange={(v) => setPlugin(k, v)} label={t} /></li>
              ))}
            </ul>
            <p className="text-[12.5px] text-ink-3 mt-3">AI add-on: ₹499 per doctor a month. Billed separately; turn it off any time.</p>
          </Card>

          {real && <AccountSettings />}

          <Card><div id="set-privacy" className="scroll-mt-24" />
            <CardTitle>Privacy and data</CardTitle>
            <div className="flex gap-3 items-start text-[13.5px] text-ink-2"><ShieldCheck size={20} className="text-accent flex-none" />
              <p>{real
                ? 'Patient consent is recorded at registration, as the DPDP Act requires. Records are stored on Cloudflare in the Asia-Pacific region and only people signed in to this clinic can see them. Every sign-in, view and change is logged.'
                : 'Patient consent is recorded at registration, as the DPDP Act requires. Every view and change is logged. You can export everything as a spreadsheet at any time.'}</p></div>
            <div className="flex flex-wrap gap-2 mt-4">
              <Button onClick={() => real ? exportCsv() : toast('Export started · we will WhatsApp you the link')}>Export all data</Button>
              {real
                ? <Button variant="danger" onClick={() => void signOut()}><RotateCcw size={15} />Sign out{user ? ` ${user.email}` : ''}</Button>
                : <Button variant="danger" onClick={() => { try { localStorage.removeItem('sahaj.clinic') } catch { /* blocked */ } location.hash = ''; location.reload() }}><RotateCcw size={15} />Restart setup (demo)</Button>}
            </div>
          </Card>
        </div>
      </div>
    </div>
  )
}

function exportCsv() {
  const { patients, invoices } = useApp.getState()
  const esc = (v: unknown) => { const t = String(v ?? ''); return /[",\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t }
  const rows: unknown[][] = [['Type', 'Patient', 'Phone', 'Date', 'Pain', 'Range (°)', 'Condition / item', 'Note', 'Amount']]
  for (const p of patients) {
    rows.push(['Patient', p.name, p.phone, p.consentAt?.slice(0, 10) ?? '', '', '', p.condition, p.goal, ''])
    for (const r of p.sessions) rows.push(['Session', p.name, p.phone, r.date, r.pain, r.rom, r.modalities.join('; '), r.note, ''])
  }
  for (const i of invoices) { const p = patients.find((x) => x.id === i.patientId); rows.push(['Bill', p?.name ?? '', p?.phone ?? '', i.date, '', '', i.items.map((x) => x.label).join('; '), `${i.id} · ${i.mode} · ${i.status}`, i.total]) }
  const blob = new Blob(['\ufeff' + rows.map((r) => r.map(esc).join(',')).join('\n')], { type: 'text/csv;charset=utf-8' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `sahaj-export-${new Date().toISOString().slice(0, 10)}.csv`
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

/** How this computer opens WhatsApp: WhatsApp Web in one tab, or the desktop app. Not shown on phones. */
function WhatsAppSetting() {
  const [t, setT] = useState<WaTarget>(waTarget)
  if (onPhone()) return null
  const pick = (v: WaTarget) => { setT(v); setWaTarget(v) }
  return (
    <Card><div id="set-whatsapp" className="scroll-mt-24" />
      <CardTitle sub="Bills, prescriptions and reminders open here, with the message ready to send. This is saved for this computer only.">WhatsApp on this computer</CardTitle>
      <Segmented size="md" value={t} onChange={pick} options={[{ value: 'web', label: 'WhatsApp Web' }, { value: 'app', label: 'WhatsApp desktop app' }]} />
      <p className="text-[13px] text-ink-3 mt-3">{t === 'web'
        ? 'Opens in one WhatsApp tab that Sahaj reuses. If WhatsApp says it is open in another window, tap "Use here" once.'
        : 'Opens the WhatsApp app installed on this computer. If nothing happens, install WhatsApp for Windows or Mac, or choose WhatsApp Web.'}</p>
    </Card>
  )
}
