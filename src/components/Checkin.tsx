// Patients check themselves in: the clinic prints or shows a QR code, the patient scans it and
// fills in their own details, and they appear on Today as waiting. See worker/join.ts.
import { Copy, Monitor, Printer, QrCode, RefreshCw } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { qrSvg } from '../lib/plans'
import { printSheet } from '../lib/print'
import { useApp, useRole } from '../lib/store'
import { SheetLogo, useClinicImage } from './ClinicImages'
import { Button, Card, CardTitle, Modal } from './ui'

// One copy of the link for the whole app, fetched once
let cached: string | null | undefined
const subs = new Set<(t: string | null) => void>()
const setCached = (t: string | null) => { cached = t; subs.forEach((f) => f(t)) }
export function useJoinLink() {
  const mode = useApp((s) => s.mode)
  const [t, setT] = useState<string | null | undefined>(cached)
  useEffect(() => {
    subs.add(setT)
    if (mode === 'app' && cached === undefined) api<{ token: string | null }>('join-link').then((r) => setCached(r.token)).catch(() => {})
    return () => { subs.delete(setT) }
  }, [mode])
  return t
}
export const joinUrl = (t: string) => `${location.origin}/?join=${t}`

function Qr({ token, size }: { token: string; size: number }) {
  const [svg, setSvg] = useState('')
  useEffect(() => { void qrSvg(joinUrl(token)).then(setSvg) }, [token])
  return <div role="img" aria-label="Check-in QR code" className="bg-white rounded-[12px] p-2 [&>svg]:w-full [&>svg]:h-full" style={{ width: size, height: size }} dangerouslySetInnerHTML={{ __html: svg }} />
}

/** The card to print and keep at the front desk */
function PrintCard({ token }: { token: string }) {
  const clinic = useApp((s) => s.clinic)
  const logo = useClinicImage('logo')
  return (
    <div id="checkin-card" className="print-area bg-white text-[#0d1f1a] w-full max-w-[420px] mx-auto rounded-[20px] px-5 py-7 sm:p-8 text-center" style={{ fontFamily: 'inherit' }}>
      <div className="flex items-center justify-center gap-3"><SheetLogo src={logo} size={46} /><div className="text-left"><div className="font-bold text-[18px] leading-tight">{clinic.name}</div>{clinic.doctor && <div className="text-[12.5px] text-[#62706b]">{clinic.doctor}</div>}</div></div>
      <div className="mt-6 text-[30px] font-bold tracking-[-0.02em] leading-tight">Scan to check in</div>
      <div className="text-[20px] font-semibold text-[#3d4a45] mt-1">चेक-इन के लिए स्कैन करें</div>
      <div className="mx-auto mt-5 w-[250px] h-[250px]"><Qr token={token} size={250} /></div>
      <ol className="mt-5 text-left text-[13.5px] leading-snug flex flex-col gap-1.5 max-w-[310px] mx-auto">
        <li><b>1.</b> Open your phone camera and point it here. <span className="text-[#62706b]">फ़ोन का कैमरा खोलकर यहाँ दिखाएँ।</span></li>
        <li><b>2.</b> Fill in your name, age and mobile number. <span className="text-[#62706b]">नाम, उम्र और मोबाइल नंबर भरें।</span></li>
        <li><b>3.</b> Take a seat. The doctor will call your token. <span className="text-[#62706b]">बैठ जाइए, डॉक्टर टोकन से बुलाएँगे।</span></li>
      </ol>
      <div className="mt-5 text-[11.5px] text-[#8a9691]">No app needed · कोई ऐप नहीं चाहिए</div>
    </div>
  )
}

/** Big QR on the screen, for a patient to scan at the desk */
export function CheckinQrDialog({ open, onClose, token }: { open: boolean; onClose: () => void; token: string }) {
  const name = useApp((s) => s.clinic.name)
  return (
    <Modal open={open} onClose={onClose} title="Check-in QR code"
      footer={<><Button onClick={onClose}>Close</Button><Button variant="primary" onClick={() => printSheet('#checkin-card', `Check-in QR - ${name}`)}><Printer size={15} />Print the card</Button></>}>
      <p className="text-[13.5px] text-ink-3 -mt-1 mb-4">Patients scan this with their phone camera, fill in their details and appear on Today as waiting, with a token number.</p>
      <div className="overflow-x-auto"><PrintCard token={token} /></div>
    </Modal>
  )
}

/** Today: open the QR when check-in is on */
export function CheckinButton() {
  const token = useJoinLink()
  const [open, setOpen] = useState(false)
  if (!token) return null
  return <><Button size="sm" onClick={() => setOpen(true)}><QrCode size={15} />Check-in QR</Button><CheckinQrDialog open={open} onClose={() => setOpen(false)} token={token} /></>
}

export function CheckinSettings() {
  const token = useJoinLink()
  const { owner } = useRole()
  const toast = useApp((s) => s.toast)
  const mode = useApp((s) => s.mode)
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [sure, setSure] = useState(false)
  if (mode !== 'app') return null
  const make = async (again: boolean) => {
    setBusy(true)
    try { const r = await api<{ token: string }>('join-link', { method: 'POST' }); setCached(r.token); toast(again ? 'New QR code made. Print the new card; the old one no longer works.' : 'Check-in by QR is on') }
    catch (e) { toast(e instanceof Error ? e.message : 'Could not turn it on', 'info') }
    setBusy(false); setSure(false)
  }
  const off = async () => {
    setBusy(true)
    try { await api('join-link', { method: 'DELETE' }); setCached(null); toast('Check-in by QR is off') } catch { toast('Could not turn it off', 'info') }
    setBusy(false)
  }
  return (
    <Card><div id="set-checkin" className="scroll-mt-24" />
      <CardTitle sub="Patients scan a QR code at the desk and fill in their own name, age and mobile number. They appear on Today as waiting, with a token number. Returning patients are matched to their record.">Patients check in by QR</CardTitle>
      {!token ? (
        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="text-[13.5px] text-ink-3 flex-1">Saves typing at the front desk. The form is in English and Hindi, and needs no app.</div>
          {owner && <Button variant="primary" disabled={busy || token === undefined} onClick={() => make(false)}><QrCode size={15} />Turn on</Button>}
        </div>
      ) : (
        <div className="flex flex-col sm:flex-row gap-5 items-start">
          <Qr token={token} size={148} />
          <div className="flex flex-col gap-2.5 min-w-0">
            <div className="text-[13.5px] text-ink-2">Print the card for the front desk, or show the code on this screen.</div>
            <div className="flex flex-wrap gap-2">
              <Button variant="primary" size="sm" onClick={() => setOpen(true)}><Printer size={15} />Print the card</Button>
              <Button size="sm" onClick={() => setOpen(true)}><Monitor size={15} />Show on screen</Button>
              <Button size="sm" onClick={() => { void navigator.clipboard?.writeText(joinUrl(token)).then(() => toast('Link copied')) }}><Copy size={15} />Copy link</Button>
            </div>
            {owner && (sure
              ? <div className="flex flex-wrap items-center gap-2 text-[13px]"><span className="text-ink-2">The printed card will stop working.</span><Button size="sm" disabled={busy} onClick={() => make(true)}>Make new code</Button><Button size="sm" onClick={() => setSure(false)}>Keep this one</Button></div>
              : <div className="flex flex-wrap gap-x-4 gap-y-1 text-[13px]">
                  <button type="button" className="text-accent-ink font-semibold inline-flex items-center gap-1" onClick={() => setSure(true)}><RefreshCw size={13} />Make a new code</button>
                  <button type="button" className="text-ink-3 font-semibold" disabled={busy} onClick={off}>Turn off</button>
                </div>)}
          </div>
          <CheckinQrDialog open={open} onClose={() => setOpen(false)} token={token} />
        </div>
      )}
    </Card>
  )
}
