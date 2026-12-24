// Handwritten prescriptions: the doctor keeps writing on paper, Sahaj takes a photo, straightens and
// cleans it, keeps it in the patient's record and sends it on WhatsApp. On a laptop, the phone's
// camera does the snapping through a one-time QR link.
import clsx from 'clsx'
import { AnimatePresence, motion } from 'motion/react'
import QRCode from 'qrcode'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Camera, Check, ChevronLeft, ChevronRight, ImagePlus, Loader2, QrCode, RotateCw, Send, Smartphone, X } from 'lucide-react'
import { api } from '../lib/api'
import { canvasToJpeg, findPaper, flatten, photoToCanvas, rotate90, whiten, type Quad } from '../lib/rxImage'
import { useApp, type FileMeta } from '../lib/store'
import type { Patient } from '../lib/data'
import { whatsappUrl, withDr } from '../lib/util'
import { Button, Card, CardTitle, Chip, Modal, Segmented } from './ui'

// ---------- where a photo lives ----------

/** Photos taken in the demo stay in this tab only. */
const local = new Map<string, string>()
export const rxSrc = (id: string) => local.get(id) ?? `/api/files/${id}`

/** Phones and tablets: the camera is right here. Laptops: pick a file, or use the phone. */
const touchFirst = () => typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches

async function saveRx(patientId: string, blob: Blob, page: number): Promise<FileMeta> {
  const s = useApp.getState()
  const name = `Prescription ${new Date().toISOString().slice(0, 10)}${page > 1 ? ` page ${page}` : ''}.jpg`
  if (s.mode !== 'app') {
    const id = 'f_demo' + Math.random().toString(36).slice(2, 10)
    local.set(id, URL.createObjectURL(blob))
    return { id, patientId, name, type: 'image/jpeg', size: blob.size, at: new Date().toISOString(), by: s.clinic.doctor, label: 'Prescription', rx: true }
  }
  const res = await fetch(`/api/files?patientId=${encodeURIComponent(patientId)}&name=${encodeURIComponent(name)}&label=Prescription&rx=1`, { method: 'POST', headers: { 'X-Sahaj': '1', 'Content-Type': 'image/jpeg' }, body: blob, credentials: 'same-origin' })
  const j = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(j.error ?? 'Could not save the photo.')
  return j as FileMeta
}

// ---------- straighten and clean ----------

type Step = 'loading' | 'crop' | 'working' | 'result'

/**
 * The photo with four corner handles placed on the paper (found automatically, draggable),
 * then the straightened, cleaned page. Also used by the phone page that sends to the laptop.
 */
export function RxEditor({ file, onCancel, onDone, doneLabel = 'Save', busy }: { file: Blob | null; onCancel: () => void; onDone: (jpeg: Blob) => void; doneLabel?: string; busy?: boolean }) {
  const [step, setStep] = useState<Step>('loading')
  const [src, setSrc] = useState<HTMLCanvasElement | null>(null)
  const [preview, setPreview] = useState('')
  const [quad, setQuad] = useState<Quad | null>(null)
  const [out, setOut] = useState<{ clean: HTMLCanvasElement; plain: HTMLCanvasElement; cleanUrl: string; plainUrl: string } | null>(null)
  const [look, setLook] = useState<'clean' | 'plain'>('clean')
  const [err, setErr] = useState('')

  const show = (c: HTMLCanvasElement) => {
    // A light copy for the screen: the full photo stays in memory for the straightening
    const k = Math.min(1, 1100 / Math.max(c.width, c.height))
    const v = document.createElement('canvas'); v.width = Math.round(c.width * k); v.height = Math.round(c.height * k)
    v.getContext('2d')!.drawImage(c, 0, 0, v.width, v.height)
    setPreview(v.toDataURL('image/jpeg', 0.8))
  }

  useEffect(() => {
    if (!file) return
    let live = true
    setStep('loading'); setErr(''); setOut(null); setLook('clean')
    photoToCanvas(file).then((c) => {
      if (!live) return
      setSrc(c); show(c); setQuad(findPaper(c)); setStep('crop')
    }).catch((e) => live && setErr(e instanceof Error ? e.message : 'Could not read that photo.'))
    return () => { live = false }
  }, [file])

  const turn = () => {
    if (!src) return
    const c = rotate90(src); setSrc(c); show(c); setQuad(findPaper(c))
  }
  const next = () => {
    if (!src || !quad) return
    setStep('working')
    // Let the spinner paint before the heavy work
    setTimeout(() => {
      try {
        const plain = flatten(src, quad)
        const clean = whiten(plain)
        setOut({ clean, plain, cleanUrl: clean.toDataURL('image/jpeg', 0.85), plainUrl: plain.toDataURL('image/jpeg', 0.85) })
        setStep('result')
      } catch { setErr('Could not straighten that photo. Try again.'); setStep('crop') }
    }, 30)
  }
  const save = async () => { if (out) onDone(await canvasToJpeg(look === 'clean' ? out.clean : out.plain)) }

  return (
    <Modal open={!!file} onClose={onCancel} wide title={step === 'result' ? 'Check the prescription' : 'Fit the corners to the paper'}
      footer={step === 'result'
        ? <><Button onClick={() => setStep('crop')}><ChevronLeft size={16} />Adjust</Button><Button variant="hero" onClick={() => void save()} disabled={busy}>{busy ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}{doneLabel}</Button></>
        : <><Button onClick={onCancel}>Cancel</Button><Button variant="hero" onClick={next} disabled={step !== 'crop'}>{step === 'working' ? <Loader2 size={16} className="animate-spin" /> : null}Next<ChevronRight size={16} /></Button></>}>
      {err && <div className="mb-3 rounded-[14px] bg-bad-bg text-bad-ink text-[13.5px] font-medium px-4 py-3">{err}</div>}
      {(step === 'crop' || step === 'working') && src && quad && (
        <div className="flex flex-col gap-3">
          <Corners src={src} url={preview} quad={quad} onChange={setQuad} />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[13px] text-ink-3">Drag the corners onto the edges of the paper.</p>
            <div className="flex gap-2">
              <Button size="sm" variant="ghost" onClick={() => setQuad([{ x: 0, y: 0 }, { x: src.width, y: 0 }, { x: src.width, y: src.height }, { x: 0, y: src.height }])}>Whole photo</Button>
              <Button size="sm" onClick={turn}><RotateCw size={15} />Rotate</Button>
            </div>
          </div>
        </div>
      )}
      {step === 'loading' && !err && <div className="h-[320px] flex items-center justify-center text-ink-3 gap-2"><Loader2 size={18} className="animate-spin" />Opening the photo…</div>}
      {step === 'result' && out && (
        <div className="flex flex-col items-center gap-3">
          <Segmented value={look} onChange={setLook} options={[{ value: 'clean', label: 'Cleaned' }, { value: 'plain', label: 'As photographed' }]} />
          <div className="w-full flex justify-center bg-ink/[.04] rounded-[16px] p-3">
            <img src={look === 'clean' ? out.cleanUrl : out.plainUrl} alt="Prescription, straightened" className="max-h-[58vh] w-auto rounded-[6px] shadow-card bg-white" />
          </div>
        </div>
      )}
    </Modal>
  )
}

/** The photo with a draggable four-corner outline. Works with a finger or a mouse. */
function Corners({ src, url, quad, onChange }: { src: HTMLCanvasElement; url: string; quad: Quad; onChange: (q: Quad) => void }) {
  const box = useRef<HTMLDivElement>(null)
  const [drag, setDrag] = useState<number | null>(null)
  const W = src.width, H = src.height
  const toImg = (e: { clientX: number; clientY: number }) => {
    const r = box.current!.getBoundingClientRect()
    return { x: Math.min(W, Math.max(0, ((e.clientX - r.left) / r.width) * W)), y: Math.min(H, Math.max(0, ((e.clientY - r.top) / r.height) * H)) }
  }
  const move = (e: React.PointerEvent) => {
    if (drag == null) return
    const q = [...quad] as Quad; q[drag] = toImg(e); onChange(q)
  }
  const nudge = (i: number, dx: number, dy: number) => {
    const q = [...quad] as Quad; const step = Math.max(W, H) / 100
    q[i] = { x: Math.min(W, Math.max(0, q[i].x + dx * step)), y: Math.min(H, Math.max(0, q[i].y + dy * step)) }; onChange(q)
  }
  const names = ['Top left', 'Top right', 'Bottom right', 'Bottom left']
  const r = Math.max(W, H) / 38
  return (
    <div className="w-full flex justify-center bg-ink/[.06] rounded-[16px] p-3 select-none">
      <div ref={box} className="relative touch-none" style={{ aspectRatio: `${W} / ${H}`, height: `min(52vh, ${Math.round(560 * H / Math.max(W, H))}px)`, maxWidth: '100%' }}
        onPointerMove={move} onPointerUp={() => setDrag(null)} onPointerCancel={() => setDrag(null)}>
        {url && <img src={url} alt="Your photo" className="absolute inset-0 w-full h-full rounded-[6px]" draggable={false} />}
        <svg viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 w-full h-full overflow-visible">
          <defs><mask id="rx-hole"><rect width={W} height={H} fill="white" /><polygon points={quad.map((p) => `${p.x},${p.y}`).join(' ')} fill="black" /></mask></defs>
          <rect width={W} height={H} fill="rgb(5 10 9 / .45)" mask="url(#rx-hole)" />
          <polygon points={quad.map((p) => `${p.x},${p.y}`).join(' ')} fill="none" stroke="rgb(var(--accent))" strokeWidth={r / 4} strokeLinejoin="round" />
          {quad.map((p, i) => (
            <g key={i} role="slider" tabIndex={0} aria-label={`${names[i]} corner`} aria-valuetext={`${Math.round(p.x)}, ${Math.round(p.y)}`}
              onPointerDown={(e) => { (e.currentTarget.ownerSVGElement as SVGSVGElement).parentElement!.setPointerCapture(e.pointerId); setDrag(i) }}
              onKeyDown={(e) => { const k: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }; if (k[e.key]) { e.preventDefault(); nudge(i, ...k[e.key]) } }}
              className="cursor-grab focus:outline-none [&:focus-visible>circle:last-child]:stroke-ink">
              <circle cx={p.x} cy={p.y} r={r * 2.2} fill="transparent" />
              <circle cx={p.x} cy={p.y} r={r} fill="white" stroke="rgb(var(--accent))" strokeWidth={r / 3.2} />
            </g>
          ))}
        </svg>
      </div>
    </div>
  )
}

// ---------- in the visit ----------

const FOLLOW = [{ d: 3, label: '3 days' }, { d: 7, label: '1 week' }, { d: 14, label: '2 weeks' }, { d: 30, label: '1 month' }]
export const followDate = (days: number) => { const t = new Date(); t.setDate(t.getDate() + days); return t }
const longDate = (d: Date) => d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })
const isoLocal = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** "Next visit" chips; the visit is booked when it is finished. Shared by the photo card and checkout. */
export function FollowUp() {
  const s = useApp()
  const d = s.draft!
  return (
    <div>
      <div className="text-[12.5px] font-semibold text-ink-2 mb-2">Next visit{d.followUp ? <span className="font-normal text-ink-3"> · {longDate(followDate(d.followUp))}, booked when you finish</span> : null}</div>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Next visit">
        <Chip on={!d.followUp} onClick={() => s.updateDraft({ followUp: undefined })}>None</Chip>
        {FOLLOW.map((f) => <Chip key={f.d} on={d.followUp === f.d} onClick={() => s.updateDraft({ followUp: f.d })}>{f.label}</Chip>)}
      </div>
    </div>
  )
}

/** Sends the photos to the patient on WhatsApp as a link to a clean page they can save. */
export async function sendRx(p: Patient, ids: string[], followUp?: number) {
  const s = useApp.getState()
  const next = followUp ? followDate(followUp) : null
  const hi = s.lang === 'hi'
  const first = p.name.split(' ')[0]
  const dr = withDr(s.clinic.doctor)
  if (s.mode !== 'app') { s.toast('Prescription sent on WhatsApp'); return }
  const w = window.open('', '_blank')
  try {
    const r = await api<{ token: string }>('rx-link', { method: 'POST', body: { patientId: p.id, files: ids, date: isoLocal(new Date()), next: next ? isoLocal(next) : '', lang: s.lang } })
    const link = `${location.origin}/?rx=${r.token}`
    const text = hi
      ? `नमस्ते ${first}, ${dr} (${s.clinic.name}) का पर्चा:\n${link}${next ? `\n\nअगली विज़िट: ${longDate(next)}` : ''}${s.clinic.phone ? `\nकोई सवाल हो तो फ़ोन करें: ${s.clinic.phone}` : ''}`
      : `Namaste ${first}, here is your prescription from ${dr}, ${s.clinic.name}:\n${link}${next ? `\n\nNext visit: ${longDate(next)}` : ''}${s.clinic.phone ? `\nQuestions? Call ${s.clinic.phone}` : ''}`
    const url = whatsappUrl(p.phone, text)
    if (w) w.location.href = url
    else window.open(url, '_blank', 'noopener')
  } catch (e) {
    w?.close()
    s.toast(e instanceof Error ? e.message : 'Could not send. Check the internet and try again.', 'info')
  }
}

/** Thumbnails of prescription photos; tap to see one full size. */
export function RxThumbs({ ids, size = 72, onRemove }: { ids: string[]; size?: number; onRemove?: (id: string) => void }) {
  const [open, setOpen] = useState<number | null>(null)
  if (!ids.length) return null
  return (
    <>
      <ul className="flex flex-wrap gap-2.5">
        {ids.map((id, i) => (
          <li key={id} className="relative">
            <button type="button" onClick={() => setOpen(i)} aria-label={`Open prescription page ${i + 1}`}
              className="block rounded-[10px] overflow-hidden border border-line-2 bg-white shadow-card hover:border-accent transition-colors" style={{ width: size, height: Math.round(size * 1.38) }}>
              <img src={rxSrc(id)} alt="" loading="lazy" className="w-full h-full object-cover object-top" />
            </button>
            {ids.length > 1 && <span className="absolute left-1 bottom-1 text-[10.5px] font-bold bg-ink/70 text-on rounded-full px-1.5 num">{i + 1}</span>}
            {onRemove && <button type="button" onClick={() => onRemove(id)} aria-label={`Remove page ${i + 1}`} className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-surface border border-line-2 shadow-card flex items-center justify-center text-ink-3 hover:text-bad-ink"><X size={13} /></button>}
          </li>
        ))}
      </ul>
      <Modal open={open !== null} onClose={() => setOpen(null)} wide title={`Prescription${ids.length > 1 ? `, page ${(open ?? 0) + 1} of ${ids.length}` : ''}`}
        footer={ids.length > 1 ? <><Button onClick={() => setOpen((o) => ((o ?? 0) + ids.length - 1) % ids.length)}><ChevronLeft size={16} />Previous</Button><Button onClick={() => setOpen((o) => ((o ?? 0) + 1) % ids.length)}>Next<ChevronRight size={16} /></Button></> : <Button onClick={() => setOpen(null)}>Close</Button>}>
        {open !== null && <div className="flex justify-center bg-ink/[.04] rounded-[16px] p-3"><img src={rxSrc(ids[open])} alt={`Prescription page ${open + 1}`} className="max-h-[66vh] w-auto rounded-[6px] bg-white shadow-card" /></div>}
      </Modal>
    </>
  )
}

/** The handwritten-prescription card at the top of every visit. */
export function PaperRxCard({ p }: { p: Patient }) {
  const s = useApp()
  const d = s.draft!
  const ids = d.rx ?? []
  const pick = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<Blob | null>(null)
  const [saving, setSaving] = useState(false)
  const [phone, setPhone] = useState(false)
  const touch = useMemo(touchFirst, [])
  const first = p.name.split(' ')[0]
  const last = [...p.sessions].reverse().find((x) => x.rx?.length)

  const done = async (jpeg: Blob) => {
    setSaving(true)
    try {
      const f = await saveRx(p.id, jpeg, ids.length + 1)
      s.addFile(f)
      const cur = useApp.getState().draft
      if (cur?.patientId === p.id) s.updateDraft({ rx: [...(cur.rx ?? []), f.id] })
      setFile(null)
      s.toast(ids.length ? `Page ${ids.length + 1} added` : `Saved to ${first}'s record`)
    } catch (e) { s.toast(e instanceof Error ? e.message : 'Could not save the photo.', 'info') }
    setSaving(false)
  }
  const remove = (id: string) => s.updateDraft({ rx: ids.filter((x) => x !== id) })

  return (
    <Card className={clsx(ids.length === 0 && 'border-dashed')}>
      <input ref={pick} type="file" accept="image/*" {...(touch ? { capture: 'environment' as const } : {})} className="hidden" aria-label="Prescription photo"
        onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) setFile(f) }} />
      {ids.length === 0 ? (
        <div className="flex flex-wrap items-center gap-4">
          <div className="w-12 h-12 rounded-[14px] grad text-white flex items-center justify-center shrink-0"><Camera size={22} /></div>
          <div className="flex-1 min-w-[220px]">
            <h2 className="text-[16px] font-semibold tracking-[-0.01em]">Wrote it on paper?</h2>
            <p className="text-[13.5px] text-ink-3 mt-0.5">Take a photo. Sahaj straightens it, keeps it in {first}'s record and sends it on WhatsApp.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="hero" onClick={() => pick.current?.click()}>{touch ? <Camera size={16} /> : <ImagePlus size={16} />}{touch ? 'Snap prescription' : 'Upload photo'}</Button>
            {!touch && s.mode === 'app' && <Button onClick={() => setPhone(true)}><QrCode size={16} />Snap from phone</Button>}
          </div>
          {last?.rx && (
            <div className="basis-full flex items-center gap-3 pt-3 border-t border-line text-[13px] text-ink-3">
              <span>Last time you wrote</span><RxThumbs ids={last.rx} size={40} />
            </div>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <CardTitle sub={`${ids.length} page${ids.length > 1 ? 's' : ''} · saved to ${first}'s record`}
            right={<div className="flex gap-2">
              <Button size="sm" onClick={() => pick.current?.click()}><Camera size={15} />Add page</Button>
              {!touch && s.mode === 'app' && <Button size="sm" onClick={() => setPhone(true)}><Smartphone size={15} />From phone</Button>}
            </div>}>Handwritten prescription</CardTitle>
          <RxThumbs ids={ids} size={84} onRemove={remove} />
          <FollowUp />
          <Button variant="primary" onClick={() => void sendRx(p, ids, d.followUp)}><Send size={16} />Send to {first} on WhatsApp</Button>
        </div>
      )}
      <RxEditor file={file} onCancel={() => setFile(null)} onDone={(b) => void done(b)} busy={saving} doneLabel={ids.length ? `Add page ${ids.length + 1}` : 'Save prescription'} />
      <SnapFromPhone open={phone} p={p} onClose={() => setPhone(false)} />
    </Card>
  )
}

// ---------- laptop: the phone sends the photo ----------

function SnapFromPhone({ open, p, onClose }: { open: boolean; p: Patient; onClose: () => void }) {
  const s = useApp()
  const [link, setLink] = useState<{ token: string; url: string; qr: string; until: number } | null>(null)
  const [got, setGot] = useState<FileMeta[]>([])
  const [err, setErr] = useState('')
  const [now, setNow] = useState(Date.now())
  const seen = useRef(new Set<string>())

  const start = async () => {
    setErr(''); setLink(null); setGot([]); seen.current = new Set()
    try {
      const r = await api<{ token: string; expiresAt: string }>('snap', { method: 'POST', body: { patientId: p.id } })
      const url = `${location.origin}/?snap=${r.token}`
      const qr = await QRCode.toDataURL(url, { margin: 1, width: 520, errorCorrectionLevel: 'M', color: { dark: '#0e1815', light: '#ffffff' } })
      setLink({ token: r.token, url, qr, until: Date.parse(r.expiresAt) })
    } catch (e) { setErr(e instanceof Error ? e.message : 'Could not make a link. Check the internet.') }
  }
  useEffect(() => { if (open) void start() }, [open]) // eslint-disable-line react-hooks/exhaustive-deps

  // Ask every 1.5 s what the phone has sent; add each new photo to the visit
  useEffect(() => {
    if (!open || !link) return
    let live = true
    const tick = async () => {
      try {
        const r = await api<{ files: FileMeta[]; expired: boolean }>(`snap/${link.token}`)
        if (!live) return
        const fresh = r.files.filter((f) => !seen.current.has(f.id))
        if (fresh.length) {
          fresh.forEach((f) => { seen.current.add(f.id); s.addFile(f) })
          const cur = useApp.getState().draft
          if (cur?.patientId === p.id) useApp.getState().updateDraft({ rx: [...(cur.rx ?? []), ...fresh.map((f) => f.id)] })
          setGot((g) => [...g, ...fresh])
        }
      } catch { /* try again next tick */ }
    }
    const t = setInterval(() => { setNow(Date.now()); void tick() }, 1500)
    return () => { live = false; clearInterval(t) }
  }, [open, link]) // eslint-disable-line react-hooks/exhaustive-deps

  const close = () => {
    if (link) void api(`snap/${link.token}`, { method: 'DELETE' }).catch(() => {})
    onClose()
  }
  const left = link ? Math.max(0, link.until - now) : 0
  const expired = !!link && left === 0
  const mm = `${Math.floor(left / 60000)}:${String(Math.floor((left % 60000) / 1000)).padStart(2, '0')}`

  return (
    <Modal open={open} onClose={close} title="Snap from your phone"
      footer={got.length ? <Button variant="hero" onClick={close}><Check size={16} />Done · {got.length} page{got.length > 1 ? 's' : ''}</Button> : <Button onClick={close}>Close</Button>}>
      <div className="flex flex-col items-center text-center gap-4">
        {err && <div className="w-full rounded-[14px] bg-bad-bg text-bad-ink text-[13.5px] font-medium px-4 py-3">{err}</div>}
        {!link && !err && <div className="h-[260px] flex items-center gap-2 text-ink-3"><Loader2 size={18} className="animate-spin" />Making a link…</div>}
        {link && (
          <>
            <ol className="text-[14px] text-ink-2 text-left self-stretch grid gap-1.5">
              <li><strong className="text-ink">1.</strong> Open your phone's camera and point it at this code.</li>
              <li><strong className="text-ink">2.</strong> Tap the link, then take a photo of the prescription.</li>
              <li><strong className="text-ink">3.</strong> It shows up here, in {p.name.split(' ')[0]}'s visit.</li>
            </ol>
            <div className={clsx('relative rounded-[20px] border border-line p-3 bg-white transition-opacity', expired && 'opacity-25')}>
              <img src={link.qr} alt="QR code to open on your phone" width={220} height={220} />
            </div>
            {expired
              ? <Button variant="primary" onClick={() => void start()}><RotateCw size={15} />Make a new code</Button>
              : <div className="text-[12.5px] text-ink-3 num flex items-center gap-2"><span className="w-1.5 h-1.5 rounded-full bg-accent animate-pulse" />{got.length ? 'Send another page, or tap Done' : 'Waiting for your phone'} · code works for {mm}</div>}
            <AnimatePresence>
              {got.length > 0 && (
                <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="self-stretch rounded-[16px] bg-good-bg border border-line p-3 flex items-center gap-3 text-left">
                  <RxThumbs ids={got.map((f) => f.id)} size={44} />
                  <div className="text-[13.5px] font-semibold text-good-ink">{got.length === 1 ? 'Got it. Page 1 is in the visit.' : `Got ${got.length} pages.`}</div>
                </motion.div>
              )}
            </AnimatePresence>
            <p className="text-[12px] text-ink-4">The code works once for this visit only and needs no sign-in on the phone. <button type="button" className="underline" onClick={() => void navigator.clipboard?.writeText(link.url).then(() => s.toast('Link copied'))}>Copy link</button></p>
          </>
        )}
      </div>
    </Modal>
  )
}

