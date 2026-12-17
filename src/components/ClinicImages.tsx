// Settings card for the doctor's signature and the clinic's payment QR, the checkout QR,
// and the signature block printed at the foot of sheets and prescriptions.
import { Eraser, ImageUp, PenLine, QrCode, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { blobToDataUrl, cleanSignature, prepareQr, removeClinicImage, saveClinicImage, type ClinicImage } from '../lib/clinicImages'
import { qrSvg, upiLink } from '../lib/plans'
import { useApp } from '../lib/store'
import { Button, Card, CardTitle, Field, Input, Modal, Switch } from './ui'

/** Where to load the signature or QR from, if the clinic has one. */
export function useClinicImage(kind: ClinicImage): string | undefined {
  const { clinic, mode } = useApp()
  if (mode !== 'app') return kind === 'signature' ? clinic.sigData : clinic.qrData
  const v = kind === 'signature' ? clinic.sigV : clinic.qrV
  return v ? `/api/clinic/image/${kind}?v=${v}` : undefined
}

/** The clinic's UPI link for an amount, when a UPI ID is set. */
export function useClinicUpi(amount?: number, note = '') {
  const { clinic } = useApp()
  return clinic.upi ? upiLink({ upi: clinic.upi, name: clinic.name }, note || clinic.name, amount) : null
}

function QrFromLink({ link, size }: { link: string; size: number }) {
  const [svg, setSvg] = useState('')
  useEffect(() => { void qrSvg(link).then(setSvg) }, [link])
  return <div role="img" aria-label="UPI QR code" className="[&>svg]:w-full [&>svg]:h-full" style={{ width: size, height: size }} dangerouslySetInnerHTML={{ __html: svg }} />
}

/** The QR a patient scans to pay: the uploaded one, or one made from the UPI ID with the amount filled in. */
export function PayQr({ amount, size = 180, note }: { amount?: number; size?: number; note?: string }) {
  const img = useClinicImage('payqr')
  const link = useClinicUpi(amount, note)
  if (img) return <img src={img} alt="Payment QR code" style={{ width: size, height: size }} className="object-contain bg-white" />
  if (link) return <QrFromLink link={link} size={size} />
  return null
}

/** Foot of a printout: payment QR on the left (if chosen), signature and name on the right. */
export function PrintFoot() {
  const { clinic } = useApp()
  const sig = useClinicImage('signature')
  const hasQr = !!(useClinicImage('payqr') || clinic.upi) && clinic.qrOnSheet
  if (!sig && !hasQr) return null
  return (
    <div className="flex items-end justify-between gap-4 pt-2 mt-1 border-t border-[#e3e8e6]">
      {hasQr ? <div className="flex items-center gap-2.5"><PayQr size={64} /><div className="text-[11px] text-[#62706b] leading-tight">Scan to pay<br />{clinic.name}{clinic.upi ? <><br />{clinic.upi}</> : null}</div></div> : <span />}
      {sig && (
        <div className="text-center min-w-[150px]">
          <img src={sig} alt="Doctor's signature" className="h-[46px] max-w-[190px] object-contain mx-auto" />
          <div className="border-t border-[#0e1815]/50 pt-1 text-[11.5px] font-semibold">{clinic.doctor}</div>
        </div>
      )}
    </div>
  )
}

/** Sign with a finger or mouse. */
function SignaturePad({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: (c: HTMLCanvasElement) => void }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const last = useRef<[number, number] | null>(null)
  const [drawn, setDrawn] = useState(false)
  const clear = () => { const c = ref.current; if (!c) return; const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); setDrawn(false) }
  useEffect(() => { if (open) requestAnimationFrame(clear) }, [open])
  const at = (e: React.PointerEvent): [number, number] => { const r = ref.current!.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * ref.current!.width, ((e.clientY - r.top) / r.height) * ref.current!.height] }
  const line = (to: [number, number]) => {
    const g = ref.current!.getContext('2d')!
    g.strokeStyle = '#0e1815'; g.lineWidth = 5; g.lineCap = 'round'; g.lineJoin = 'round'
    g.beginPath(); const from = last.current ?? to; g.moveTo(from[0], from[1]); g.lineTo(to[0], to[1]); g.stroke()
    last.current = to; setDrawn(true)
  }
  return (
    <Modal open={open} onClose={onClose} title="Sign here" footer={<><Button onClick={clear}><Eraser size={15} />Clear</Button><div className="flex-1" /><Button onClick={onClose}>Cancel</Button><Button variant="primary" disabled={!drawn} onClick={() => onDone(ref.current!)}>Use this signature</Button></>}>
      <p className="text-[13.5px] text-ink-3 mb-3">Sign with your finger, a stylus or the mouse.</p>
      <canvas ref={ref} width={900} height={300} aria-label="Signature pad" className="w-full aspect-[3/1] rounded-[16px] border-2 border-dashed border-line-2 bg-white touch-none cursor-crosshair"
        onPointerDown={(e) => { (e.target as Element).setPointerCapture(e.pointerId); last.current = null; line(at(e)) }}
        onPointerMove={(e) => { if (e.buttons) line(at(e)) }}
        onPointerUp={() => { last.current = null }} />
    </Modal>
  )
}

function ImageSlot({ title, hint, img, empty, busy, children }: { title: string; hint: string; img?: ReactNode; empty: ReactNode; busy: boolean; children: ReactNode }) {
  return (
    <div className="rounded-[20px] border border-line p-4 flex flex-col gap-3">
      <div><div className="text-[14px] font-semibold">{title}</div><div className="text-[12.5px] text-ink-3">{hint}</div></div>
      <div className={`h-[150px] rounded-[14px] flex items-center justify-center overflow-hidden ${img ? 'bg-white border border-line' : 'bg-ink/[.035] border border-dashed border-line-2'} ${busy ? 'opacity-50' : ''}`}>{img ?? empty}</div>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  )
}

export function SignatureQrSettings() {
  const { clinic, setClinic, mode, toast } = useApp()
  const sig = useClinicImage('signature')
  const qr = useClinicImage('payqr')
  const [busy, setBusy] = useState<ClinicImage | null>(null)
  const [pad, setPad] = useState(false)
  const sigInput = useRef<HTMLInputElement>(null), qrInput = useRef<HTMLInputElement>(null)
  const save = async (kind: ClinicImage, blob: Blob) => {
    setBusy(kind)
    try {
      if (mode !== 'app') setClinic(kind === 'signature' ? { sigData: await blobToDataUrl(blob) } : { qrData: await blobToDataUrl(blob) })
      else { const v = await saveClinicImage(kind, blob); setClinic(kind === 'signature' ? { sigV: v } : { qrV: v }) }
      toast(kind === 'signature' ? 'Signature saved; it prints on every sheet' : 'Payment QR saved')
    } catch (e) { toast(e instanceof Error ? e.message : 'Could not save', 'info') } finally { setBusy(null) }
  }
  const remove = async (kind: ClinicImage) => {
    try {
      if (mode === 'app') await removeClinicImage(kind)
      setClinic(kind === 'signature' ? { sigV: undefined, sigData: undefined } : { qrV: undefined, qrData: undefined })
    } catch (e) { toast(e instanceof Error ? e.message : 'Could not remove', 'info') }
  }
  const fromFile = (kind: ClinicImage) => async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]; e.target.value = ''
    if (!f) return
    if (!f.type.startsWith('image/')) { toast('Choose a photo or screenshot (JPG or PNG)', 'info'); return }
    const url = URL.createObjectURL(f)
    try { await save(kind, kind === 'signature' ? await cleanSignature(url) : await prepareQr(url)) }
    catch (err) { toast(err instanceof Error ? err.message : 'Could not read that image', 'info') }
    finally { URL.revokeObjectURL(url) }
  }
  const upiOk = !clinic.upi || /^[\w.-]{2,}@[a-z]{2,}$/i.test(clinic.upi)
  return (
    <Card>
      <CardTitle sub="Your signature prints on sheets and prescriptions; patients scan the QR to pay at checkout">Signature and payment QR</CardTitle>
      <div className="grid sm:grid-cols-2 gap-4">
        <ImageSlot title="Signature" hint="A photo of your signature on white paper, or sign on screen. The paper is removed automatically." img={sig ? <img src={sig} alt="Your signature" className="max-h-[110px] max-w-[85%] object-contain" /> : undefined}
          empty={<span className="text-[13px] text-ink-3 flex items-center gap-2"><PenLine size={16} />No signature yet</span>} busy={busy === 'signature'}>
          <Button size="sm" onClick={() => sigInput.current?.click()} disabled={!!busy}><ImageUp size={14} />{sig ? 'Replace photo' : 'Upload photo'}</Button>
          <Button size="sm" onClick={() => setPad(true)} disabled={!!busy}><PenLine size={14} />Sign on screen</Button>
          {sig && <Button size="sm" variant="ghost" onClick={() => void remove('signature')} aria-label="Remove signature"><Trash2 size={14} />Remove</Button>}
          <input ref={sigInput} type="file" accept="image/*" capture="environment" hidden aria-label="Signature photo" onChange={fromFile('signature')} />
        </ImageSlot>
        <ImageSlot title="Payment QR" hint="Upload your UPI QR (from PhonePe, GPay, Paytm or your bank), or type your UPI ID below." img={qr ? <img src={qr} alt="Your payment QR" className="h-[134px] w-[134px] object-contain" /> : clinic.upi && upiOk ? <PayQr size={134} /> : undefined}
          empty={<span className="text-[13px] text-ink-3 flex items-center gap-2"><QrCode size={16} />No QR yet</span>} busy={busy === 'payqr'}>
          <Button size="sm" onClick={() => qrInput.current?.click()} disabled={!!busy}><ImageUp size={14} />{qr ? 'Replace QR' : 'Upload QR'}</Button>
          {qr && <Button size="sm" variant="ghost" onClick={() => void remove('payqr')} aria-label="Remove payment QR"><Trash2 size={14} />Remove</Button>}
          <input ref={qrInput} type="file" accept="image/*" hidden aria-label="Payment QR image" onChange={fromFile('payqr')} />
        </ImageSlot>
      </div>
      <div className="grid sm:grid-cols-2 gap-4 mt-4">
        <Field label="UPI ID (optional)" hint={qr ? 'Your uploaded QR is shown. With only a UPI ID, the QR fills in the bill amount for the patient.' : 'Makes a QR with the bill amount already filled in.'}>
          <Input value={clinic.upi ?? ''} onChange={(e) => setClinic({ upi: e.target.value.trim().slice(0, 60) })} placeholder="e.g. physiomitra@okhdfcbank" aria-invalid={!upiOk} />
        </Field>
        <div className="flex items-center justify-between gap-3 rounded-[16px] bg-ink/[.035] px-4 py-3 self-end">
          <div><div className="text-[14px] font-semibold">Print the QR on sheets</div><div className="text-[12.5px] text-ink-3">Small, at the bottom, beside your signature</div></div>
          <Switch on={!!clinic.qrOnSheet} onChange={(v) => setClinic({ qrOnSheet: v })} label="Print the QR on sheets" />
        </div>
      </div>
      {!upiOk && <p className="text-[12.5px] text-bad-ink mt-2">That doesn't look like a UPI ID. It looks like name@bank.</p>}
      <SignaturePad open={pad} onClose={() => setPad(false)} onDone={(c) => { setPad(false); void cleanSignature(c).then((b) => save('signature', b)).catch((e) => toast(e instanceof Error ? e.message : 'Could not save', 'info')) }} />
    </Card>
  )
}
