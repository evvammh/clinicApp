// Opened by scanning the clinic's check-in QR code, on the patient's own phone. No sign-in.
// The patient types their details once; they appear on the doctor's Today as waiting, with a token.
import { AlertTriangle, Check, Loader2, Phone } from 'lucide-react'
import { motion } from 'motion/react'
import { useEffect, useState } from 'react'
import clsx from 'clsx'
import { LinkLogo } from '../components/ClinicImages'
import { applyMode, applyTheme } from '../lib/store'
import { CLINIC_TYPES, type ClinicTypeKey } from '../lib/data'
import { withDr } from '../lib/util'

interface Info { type: string; name: string; doctor: string; phone: string; address: string; lang: 'en' | 'hi'; logo: boolean; open: boolean }
type Lang = 'en' | 'hi'

const REGIONS = ['Neck', 'Shoulder', 'Lower back', 'Hip', 'Knee', 'Ankle'] as const
const T = {
  en: {
    checkin: 'Check in', welcome: 'Welcome', sub: 'Fill this in while you wait. It takes a minute.',
    mobile: 'Mobile number', mobileP: "Parent's mobile number", name: 'Full name', nameP: "Child's full name",
    age: 'Age', years: 'years', dob: 'Date of birth', sex: 'Gender', m: 'Male', f: 'Female', boy: 'Boy', girl: 'Girl',
    where: 'Where does it hurt?', other: 'Somewhere else', tell: 'Tell us a little', opt: 'optional',
    why: 'What brings you in today?', whyHint: 'e.g. fever and cough for 3 days',
    tellHint: 'e.g. knee pain for 2 weeks, worse on stairs',
    agree: (c: string) => `I agree that ${c} keeps my details and treatment records.`,
    agreeP: (c: string) => `I am the parent or guardian, and agree that ${c} keeps my child's details and treatment records.`,
    done: 'You are checked in', token: 'Your token', seat: 'Please take a seat. The doctor will call you.', thanks: 'Thank you',
    call: 'Call the clinic', closed: 'Check-in is not available right now. Please tell the front desk.', sending: 'Checking in…',
    again: 'Check in someone else',
  },
  hi: {
    checkin: 'चेक-इन करें', welcome: 'स्वागत है', sub: 'इंतज़ार करते हुए यह भर दें। एक मिनट लगेगा।',
    mobile: 'मोबाइल नंबर', mobileP: 'माता-पिता का मोबाइल नंबर', name: 'पूरा नाम', nameP: 'बच्चे का पूरा नाम',
    age: 'उम्र', years: 'साल', dob: 'जन्म तिथि', sex: 'लिंग', m: 'पुरुष', f: 'महिला', boy: 'लड़का', girl: 'लड़की',
    where: 'दर्द कहाँ है?', other: 'कहीं और', tell: 'थोड़ा बताइए', opt: 'ज़रूरी नहीं',
    why: 'आज किस लिए आए हैं?', whyHint: 'जैसे 3 दिन से बुखार और खाँसी',
    tellHint: 'जैसे 2 हफ़्ते से घुटने में दर्द, सीढ़ी पर ज़्यादा',
    agree: (c: string) => `मैं सहमत हूँ कि ${c} मेरी जानकारी और इलाज का रिकॉर्ड रखे।`,
    agreeP: (c: string) => `मैं माता-पिता/अभिभावक हूँ, और सहमत हूँ कि ${c} मेरे बच्चे की जानकारी और इलाज का रिकॉर्ड रखे।`,
    done: 'आपका चेक-इन हो गया', token: 'आपका टोकन', seat: 'कृपया बैठ जाइए। डॉक्टर आपको बुलाएँगे।', thanks: 'धन्यवाद',
    call: 'क्लिनिक को कॉल करें', closed: 'अभी चेक-इन नहीं हो सकता। कृपया रिसेप्शन पर बताइए।', sending: 'चेक-इन हो रहा है…',
    again: 'किसी और का चेक-इन करें',
  },
}
const RG: Record<Lang, Record<string, string>> = {
  en: Object.fromEntries(REGIONS.map((r) => [r, r])),
  hi: { Neck: 'गर्दन', Shoulder: 'कंधा', 'Lower back': 'कमर', Hip: 'कूल्हा', Knee: 'घुटना', Ankle: 'टखना / एड़ी' },
}

const todayIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const box = 'w-full h-[52px] rounded-[14px] border border-line-2 bg-surface px-4 text-[17px] outline-none focus:border-accent focus:ring-4 focus:ring-accent/15'

export function JoinPage({ token }: { token: string }) {
  const [info, setInfo] = useState<Info | null>(null)
  const [err, setErr] = useState('')
  const [lang, setLang] = useState<Lang>('en')
  const memo = 'sahaj.join.' + token
  const saved = (() => { try { return JSON.parse(localStorage.getItem(memo) ?? '{}') as Record<string, string> } catch { return {} } })()
  const [phone, setPhone] = useState(saved.phone ?? '')
  const [name, setName] = useState(saved.name ?? '')
  const [age, setAge] = useState(saved.age ?? '')
  const [dob, setDob] = useState(saved.dob ?? '')
  const [sex, setSex] = useState<'M' | 'F' | ''>((saved.sex as 'M' | 'F') ?? '')
  const [region, setRegion] = useState('')
  const [problem, setProblem] = useState('')
  const [consent, setConsent] = useState(false)
  const [bot, setBot] = useState('')
  const [busy, setBusy] = useState(false)
  const [fail, setFail] = useState('')
  const [done, setDone] = useState<{ token: string; first: string } | null>(null)

  useEffect(() => {
    applyTheme('physio'); applyMode('light'); document.title = 'Check in'
    fetch(`/api/join/${encodeURIComponent(token)}`).then(async (r) => {
      const j = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(j.error ?? 'This check-in code could not be opened. Please tell the front desk.')
      applyTheme((j.type in CLINIC_TYPES ? j.type : 'physio') as ClinicTypeKey); setInfo(j); setLang(j.lang); document.title = `Check in · ${j.name}`
    }).catch((e) => setErr(e.message))
  }, [token])

  if (err) return <Centre><AlertTriangle className="mx-auto text-warn-ink" /><p className="mt-3 text-[16px] max-w-[320px]">{err}</p></Centre>
  if (!info) return <Centre><div className="text-ink-3 flex items-center gap-2 justify-center"><Loader2 size={18} className="animate-spin" />Opening…</div></Centre>
  const t = T[lang]
  const child = info.type === 'paeds'
  const physio = info.type === 'physio'
  const tel = info.phone.replace(/[^\d+]/g, '')
  const ten = phone.replace(/\D/g, '').replace(/^(91|0)(?=\d{10}$)/, '')
  const ok = /^[6-9]\d{9}$/.test(ten) && name.trim().length >= 2 && !!sex && (child ? !!dob : age.trim() !== '' && +age >= 0 && +age <= 110) && consent && info.open

  const send = async () => {
    setBusy(true); setFail('')
    try {
      const r = await fetch(`/api/join/${encodeURIComponent(token)}`, { method: 'POST', headers: { 'X-Sahaj': '1', 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: ten, name: name.trim(), sex, ...(child ? { dob } : { age: Number(age) }), region: region && region !== 'other' ? region : undefined, problem: problem.trim(), consent: true, website: bot }) })
      const j = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(j.error ?? 'Could not check in. Please try again.')
      try { localStorage.setItem(memo, JSON.stringify({ phone: ten, name: name.trim(), sex, age, dob })) } catch { /* private mode */ }
      setDone({ token: j.token, first: j.first }); window.scrollTo({ top: 0 })
    } catch (e) { setFail(e instanceof Error ? e.message : String(e)) }
    setBusy(false)
  }
  const again = () => { setDone(null); setPhone(''); setName(''); setAge(''); setDob(''); setSex(''); setRegion(''); setProblem(''); setConsent(false); try { localStorage.removeItem(memo) } catch { /* ignore */ } }

  return (
    <div className="min-h-full bg-bg">
      <header className="grad text-white px-6 pt-7 pb-14">
        <div className="max-w-[560px] mx-auto">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">{info.logo && <LinkLogo token={token} />}<div className="text-[13.5px] font-medium opacity-90 truncate">{info.name}</div></div>
            <div className="flex rounded-full bg-white/20 p-0.5 text-[13px] font-semibold shrink-0" role="group" aria-label="Language">
              {(['en', 'hi'] as const).map((l) => <button key={l} type="button" onClick={() => setLang(l)} aria-pressed={lang === l} className={clsx('px-3 h-8 rounded-full', lang === l ? 'bg-white text-accent-ink' : 'text-white')}>{l === 'en' ? 'English' : 'हिंदी'}</button>)}
            </div>
          </div>
          <h1 className="text-[30px] font-bold tracking-[-0.03em] leading-tight mt-4">{done ? t.done : t.welcome}</h1>
          <p className="text-[15px] opacity-90 mt-1">{done ? `${t.thanks}, ${done.first}` : info.doctor ? `${withDr(info.doctor)} · ${t.sub}` : t.sub}</p>
        </div>
      </header>

      <main className="max-w-[560px] mx-auto px-4 -mt-8 pb-12">
        {done ? (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col gap-4">
            <div className="bg-surface rounded-[26px] border border-line shadow-card px-6 py-8 text-center">
              <div className="w-14 h-14 rounded-full grad text-white flex items-center justify-center mx-auto"><Check size={28} strokeWidth={3} /></div>
              <div className="text-[14px] text-ink-3 mt-5">{t.token}</div>
              <div className="num text-[64px] font-bold tracking-[-0.04em] leading-none mt-1 text-accent-ink">{done.token}</div>
              <p className="text-[16px] mt-5 text-ink-2">{t.seat}</p>
            </div>
            {tel && <a href={`tel:${tel}`} className="h-14 rounded-[18px] bg-surface border border-line text-ink font-semibold text-[16px] flex items-center justify-center gap-2"><Phone size={18} />{t.call}</a>}
            <button type="button" onClick={again} className="text-[14px] font-semibold text-accent-ink py-2">{t.again}</button>
          </motion.div>
        ) : (
          <form className="bg-surface rounded-[26px] border border-line shadow-card p-5 flex flex-col gap-5" onSubmit={(e) => { e.preventDefault(); if (ok && !busy) void send() }}>
            {!info.open && <p className="rounded-[14px] bg-warn-bg text-warn-ink text-[14px] px-4 py-3">{t.closed}</p>}
            <Q label={child ? t.mobileP : t.mobile} htmlFor="j-phone">
              <div className="flex items-center gap-2"><span className="h-[52px] px-3 rounded-[14px] bg-ink/[.05] flex items-center text-[16px] text-ink-3 num">+91</span>
                <input id="j-phone" className={box + ' num'} inputMode="tel" autoComplete="tel-national" value={phone} onChange={(e) => setPhone(e.target.value.replace(/[^\d ]/g, '').slice(0, 14))} placeholder="98765 43210" /></div>
            </Q>
            <Q label={child ? t.nameP : t.name} htmlFor="j-name"><input id="j-name" className={box} autoComplete={child ? 'off' : 'name'} value={name} onChange={(e) => setName(e.target.value.slice(0, 80))} /></Q>
            <div className="grid grid-cols-2 gap-3">
              {child
                ? <Q label={t.dob} htmlFor="j-dob"><input id="j-dob" type="date" className={box + ' text-[16px]'} max={todayIso()} min="2005-01-01" value={dob} onChange={(e) => setDob(e.target.value)} /></Q>
                : <Q label={`${t.age} (${t.years})`} htmlFor="j-age"><input id="j-age" className={box + ' num'} inputMode="numeric" value={age} onChange={(e) => setAge(e.target.value.replace(/\D/g, '').slice(0, 3))} /></Q>}
              <div className="flex flex-col gap-1.5"><span className="text-[14px] font-semibold text-ink-2">{t.sex}</span>
                <div className="grid grid-cols-2 gap-1.5 h-[52px]" role="radiogroup" aria-label={t.sex}>
                  {(['M', 'F'] as const).map((v) => <button key={v} type="button" role="radio" aria-checked={sex === v} onClick={() => setSex(v)} className={clsx('rounded-[14px] border text-[15px] font-semibold', sex === v ? 'grad text-white border-transparent' : 'border-line-2 text-ink-2')}>{child ? (v === 'M' ? t.boy : t.girl) : v === 'M' ? t.m : t.f}</button>)}
                </div></div>
            </div>
            {physio && (
              <div className="flex flex-col gap-2"><span className="text-[14px] font-semibold text-ink-2">{t.where}</span>
                <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t.where}>
                  {[...REGIONS, 'other'].map((r) => <button key={r} type="button" role="radio" aria-checked={region === r} onClick={() => setRegion(region === r ? '' : r)} className={clsx('h-11 px-4 rounded-full border text-[15px] font-medium', region === r ? 'grad text-white border-transparent' : 'border-line-2 text-ink-2')}>{r === 'other' ? t.other : RG[lang][r]}</button>)}
                </div></div>
            )}
            <Q label={<>{physio ? t.tell : t.why} <span className="font-normal text-ink-4">({t.opt})</span></>} htmlFor="j-why">
              <textarea id="j-why" rows={2} className={box + ' h-auto py-3 text-[16px] resize-none'} value={problem} onChange={(e) => setProblem(e.target.value.slice(0, 200))} placeholder={physio ? t.tellHint : t.whyHint} />
            </Q>
            <input type="text" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" name="website" value={bot} onChange={(e) => setBot(e.target.value)} />
            <label className="flex items-start gap-3 text-[14.5px] text-ink-2 leading-snug cursor-pointer">
              <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 w-6 h-6 accent-[rgb(var(--accent))] shrink-0" />
              <span>{child ? t.agreeP(info.name) : t.agree(info.name)}</span>
            </label>
            {fail && <p className="text-[14px] text-bad-ink" role="alert">{fail}</p>}
            <button type="submit" disabled={!ok || busy} className="h-14 rounded-[18px] grad text-white font-semibold text-[17px] flex items-center justify-center gap-2 shadow-card disabled:opacity-40">
              {busy ? <><Loader2 size={18} className="animate-spin" />{t.sending}</> : t.checkin}
            </button>
          </form>
        )}
        <p className="text-[12px] text-ink-4 text-center mt-5">{info.name}{info.address ? ` · ${info.address}` : ''}</p>
      </main>
    </div>
  )
}

function Q({ label, htmlFor, children }: { label: React.ReactNode; htmlFor: string; children: React.ReactNode }) {
  return <div className="flex flex-col gap-1.5"><label htmlFor={htmlFor} className="text-[14px] font-semibold text-ink-2">{label}</label>{children}</div>
}
function Centre({ children }: { children: React.ReactNode }) {
  return <div className="min-h-full flex items-center justify-center p-8 text-center"><div>{children}</div></div>
}
