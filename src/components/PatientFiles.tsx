import { FileText, ImagePlus, Loader2, PenLine, Tag, Trash2, X } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useApp, useRole, type FileMeta } from '../lib/store'
import { Button, Card, Chip, Empty, Input, Modal } from './ui'
import type { ClinicTypeKey } from '../lib/data'
import { Markup } from './Markup'

/** Make phone photos smaller before upload: longest side 2000px, JPEG. PDFs pass through. */
async function prepare(file: File): Promise<{ blob: Blob; type: string; name: string }> {
  if (!file.type.startsWith('image/') || file.type === 'image/heic') return { blob: file, type: file.type || 'application/octet-stream', name: file.name }
  try {
    const bmp = await createImageBitmap(file)
    const scale = Math.min(1, 2000 / Math.max(bmp.width, bmp.height))
    if (scale === 1 && file.size < 1.5e6) return { blob: file, type: file.type, name: file.name }
    const c = document.createElement('canvas')
    c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale)
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height)
    const blob = await new Promise<Blob>((r) => c.toBlob((b) => r(b!), 'image/jpeg', 0.85))
    return { blob, type: 'image/jpeg', name: file.name.replace(/\.[^.]+$/, '') + '.jpg' }
  } catch { return { blob: file, type: file.type, name: file.name } }
}

/** What doctors usually upload, by clinic type. Anything else can be typed. */
const REPORTS: Record<ClinicTypeKey, string[]> = {
  physio: ['MRI', 'X-ray', 'CT scan', 'Ultrasound', 'NCV / EMG', 'Blood test', "Doctor's prescription", 'Discharge summary', 'Progress photo'],
  dental: ['OPG', 'IOPA X-ray', 'CBCT', 'Intraoral photo', 'Blood test', 'Prescription', 'Consent form'],
  gynae: ['Ultrasound', 'Blood test', 'Urine test', 'Pap smear', "Doctor's prescription", 'Discharge summary'],
  general: ['Blood test', 'X-ray', 'Ultrasound', 'ECG', 'CT scan', 'MRI', "Doctor's prescription", 'Discharge summary'],
  paeds: ['Blood test', 'X-ray', 'Ultrasound', 'Vaccination card', "Doctor's prescription", 'Discharge summary'],
  derm: ['Skin photo', 'Biopsy report', 'Blood test', "Doctor's prescription"],
  eye: ['OCT', 'Visual field', 'Fundus photo', 'Blood test', "Doctor's prescription"],
}
const typeOf = (label?: string) => (label ?? '').split(' · ')[0]

/** Asks what the files are before upload, or changes the type of one file. */
function LabelDialog({ open, title, files, initial, options, onCancel, onSave }: { open: boolean; title: string; files?: File[]; initial?: string; options: string[]; onCancel: () => void; onSave: (label: string) => void }) {
  const [kind, setKind] = useState('')
  const [detail, setDetail] = useState('')
  const [seen, setSeen] = useState<string | undefined>(undefined)
  const key = `${open}|${initial ?? ''}`
  if (seen !== key) { // reset each time it opens
    setSeen(key)
    const [k, ...rest] = (initial ?? '').split(' · ')
    setKind(k ?? ''); setDetail(rest.join(' · '))
  }
  const label = [kind.trim(), detail.trim()].filter(Boolean).join(' · ')
  const custom = kind && !options.includes(kind)
  return (
    <Modal open={open} onClose={onCancel} title={title}
      footer={<><Button onClick={onCancel}>Cancel</Button><Button variant="primary" onClick={() => onSave(label)}>{files ? (label ? `Upload ${label.length > 24 ? 'files' : label}` : 'Upload without a type') : 'Save'}</Button></>}>
      <div className="flex flex-col gap-4 text-[14px]">
        {files && <div className="text-[13px] text-ink-3 truncate">{files.length === 1 ? files[0].name : `${files.length} files: ${files.map((f) => f.name).join(', ')}`}</div>}
        <div>
          <div className="text-[12.5px] font-semibold text-ink-2 mb-2">Type of report</div>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Type of report">
            {options.map((o) => <Chip key={o} on={kind === o} onClick={() => setKind(kind === o ? '' : o)}>{o}</Chip>)}
            {custom && <Chip on onClick={() => setKind('')}>{kind}</Chip>}
          </div>
          <Input aria-label="Other type" value={custom ? kind : ''} onChange={(e) => setKind(e.target.value.slice(0, 30))} placeholder="Something else? Type it, e.g. Bone density scan" className="!h-10 mt-2.5 w-full" />
        </div>
        <label className="flex flex-col gap-1.5">
          <span className="text-[12.5px] font-semibold text-ink-2">Details (optional)</span>
          <Input aria-label="Report details" value={detail} onChange={(e) => setDetail(e.target.value.slice(0, 40))} placeholder="e.g. Lumbar spine, 12 Dec" className="!h-10 w-full" />
        </label>
      </div>
    </Modal>
  )
}

const kb = (n: number) => (n > 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1e3))} KB`)

export function PatientFiles({ patientId, patientName }: { patientId: string; patientName: string }) {
  const { files, addFile, removeFile, updateFile, toast, mode, offline, clinic } = useApp()
  const { desk } = useRole()
  const mine = files.filter((f) => f.patientId === patientId)
  const [busy, setBusy] = useState(0)
  const [drag, setDrag] = useState(false)
  const [view, setView] = useState<FileMeta | null>(null)
  const [del, setDel] = useState<FileMeta | null>(null)
  const [mark, setMark] = useState<FileMeta | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const [pending, setPending] = useState<File[] | null>(null)
  const [relabel, setRelabel] = useState<FileMeta | null>(null)
  const [only, setOnly] = useState('')
  const options = REPORTS[clinic.type] ?? REPORTS.general
  const kinds = [...new Set(mine.map((f) => typeOf(f.label)).filter(Boolean))]
  const shown = only && kinds.includes(only) ? mine.filter((f) => typeOf(f.label) === only) : mine
  const choose = (list: FileList | File[]) => { const a = Array.from(list); if (a.length) setPending(a) }

  const upload = async (list: FileList | File[], label = '') => {
    if (useApp.getState().blocked()) return
    if (mode !== 'app') { toast(`${list.length} file${list.length > 1 ? 's' : ''} added to ${patientName.split(' ')[0]}'s record`); return }
    if (offline || !navigator.onLine) { toast('Files need an internet connection. Try again when you are online.', 'info'); return }
    for (const f of Array.from(list)) {
      setBusy((n) => n + 1)
      try {
        const { blob, type, name } = await prepare(f)
        const res = await fetch(`/api/files?patientId=${encodeURIComponent(patientId)}&name=${encodeURIComponent(name)}${label ? `&label=${encodeURIComponent(label)}` : ''}`, { method: 'POST', headers: { 'X-Sahaj': '1', 'Content-Type': type }, body: blob, credentials: 'same-origin' })
        const j = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(j.error ?? 'Upload failed')
        addFile(j as FileMeta)
      } catch (e) { toast(e instanceof Error ? e.message : 'Upload failed', 'info') }
      setBusy((n) => n - 1)
    }
  }

  const saveLabel = async (f: FileMeta, label: string) => {
    setRelabel(null)
    if (mode !== 'app') { updateFile({ ...f, label: label || undefined }); return }
    try {
      const res = await fetch(`/api/files/${f.id}`, { method: 'PATCH', headers: { 'X-Sahaj': '1', 'Content-Type': 'application/json' }, body: JSON.stringify({ label }), credentials: 'same-origin' })
      const j = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(j.error ?? 'Could not save')
      updateFile(j as FileMeta)
    } catch (e) { toast(e instanceof Error ? e.message : 'Could not save', 'info') }
  }

  const remove = async (f: FileMeta) => {
    setDel(null)
    try {
      const res = await fetch(`/api/files/${f.id}`, { method: 'DELETE', headers: { 'X-Sahaj': '1' }, credentials: 'same-origin' })
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? 'Could not delete')
      removeFile(f.id); toast('File deleted')
    } catch (e) { toast(e instanceof Error ? e.message : 'Could not delete', 'info') }
  }

  return (
    <Card>
      <div
        onDragOver={(e) => { e.preventDefault(); setDrag(true) }} onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); if (e.dataTransfer.files.length) choose(e.dataTransfer.files) }}
        className={`flex flex-col items-center justify-center gap-2 border-2 border-dashed rounded-[18px] p-8 text-center transition-colors ${drag ? 'border-accent bg-accent/[.05]' : 'border-line-2'}`}>
        {busy ? <Loader2 size={26} className="text-accent animate-spin" /> : <ImagePlus size={26} className="text-accent" />}
        <span className="font-semibold">{busy ? `Uploading ${busy} file${busy > 1 ? 's' : ''}…` : 'Add a report, scan or photo'}</span>
        <span className="text-[13px] text-ink-3">Drop files here, or take a photo with your phone. You'll pick what it is: MRI, X-ray, blood test… JPG, PNG or PDF, up to 10 MB.</span>
        <div className="flex gap-2 mt-2">
          <Button size="sm" variant="primary" onClick={() => input.current?.click()}>Choose files</Button>
        </div>
        <input ref={input} type="file" multiple accept="image/*,application/pdf" className="sr-only" onChange={(e) => { if (e.target.files?.length) choose(e.target.files); e.target.value = '' }} />
      </div>

      {mine.length === 0 ? (
        mode === 'app' && <div className="mt-2"><Empty icon={<FileText size={22} />} title="No files yet" sub="Reports the patient brings, X-rays and progress photos go here." /></div>
      ) : (
        <>
        {kinds.length > 1 && (
          <div className="mt-5 flex flex-wrap gap-2" role="group" aria-label="Show files of type">
            <Chip on={!only || !kinds.includes(only)} onClick={() => setOnly('')}>All · {mine.length}</Chip>
            {kinds.map((k) => <Chip key={k} on={only === k} onClick={() => setOnly(only === k ? '' : k)}>{k} · {mine.filter((f) => typeOf(f.label) === k).length}</Chip>)}
          </div>
        )}
        <ul className={`${kinds.length > 1 ? 'mt-3' : 'mt-5'} grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3`}>
          <AnimatePresence initial={false}>
            {shown.map((f) => (
              <motion.li key={f.id} layout initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }} className="group relative rounded-[16px] border border-line overflow-hidden bg-surface-2">
                <button type="button" onClick={() => f.type === 'application/pdf' ? window.open(`/api/files/${f.id}`, '_blank', 'noopener') : setView(f)} className="block w-full text-left">
                  <div className="aspect-[4/3] bg-ink/[.04] flex items-center justify-center overflow-hidden">
                    {f.type.startsWith('image/') && f.type !== 'image/heic'
                      ? <img src={`/api/files/${f.id}`} alt={f.name} loading="lazy" className="w-full h-full object-cover" />
                      : <FileText size={34} className="text-ink-3" />}
                  </div>
                  <div className="p-2.5 pb-1"><div className="text-[13px] font-semibold truncate">{f.label ?? f.name}</div><div className="text-[11.5px] text-ink-3 truncate">{f.label ? `${f.name} · ` : ''}{new Date(f.at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })} · {kb(f.size)}</div></div>
                </button>
                <button type="button" onClick={() => setRelabel(f)} aria-label={f.label ? `Change type of ${f.label}` : `Add type to ${f.name}`}
                  className={`mx-2.5 mb-2.5 inline-flex items-center gap-1 text-[11.5px] font-semibold rounded-full ${f.label ? 'text-ink-3 hover:text-accent-ink' : 'h-6 px-2 bg-accent/[.1] text-accent-ink'}`}><Tag size={11} />{f.label ? 'Change type' : 'Add type'}</button>
                {!desk && <button type="button" aria-label={`Delete ${f.name}`} onClick={() => setDel(f)} className="absolute right-2 top-2 w-8 h-8 rounded-full bg-surface/90 shadow-card text-ink-3 hover:text-bad-ink flex items-center justify-center opacity-0 group-hover:opacity-100 focus:opacity-100"><Trash2 size={15} /></button>}
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
        </>
      )}
      <LabelDialog open={!!pending} title="What are you uploading?" files={pending ?? undefined} options={options} onCancel={() => setPending(null)} onSave={(l) => { const list = pending!; setPending(null); void upload(list, l) }} />
      <LabelDialog open={!!relabel} title="Type of report" initial={relabel?.label} options={options} onCancel={() => setRelabel(null)} onSave={(l) => relabel && void saveLabel(relabel, l)} />

      {createPortal(<AnimatePresence>
        {view && (
          <motion.div className="fixed inset-0 z-[70] bg-black/85 flex items-center justify-center p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setView(null)}>
            <img src={`/api/files/${view.id}`} alt={view.name} className="max-w-full max-h-full rounded-lg" />
            <div className="absolute right-4 top-4 flex gap-2">
              {!desk && mode === 'app' && <button type="button" onClick={(e) => { e.stopPropagation(); setMark(view); setView(null) }} className="h-11 px-4 rounded-full bg-white text-black font-semibold text-[14px] flex items-center gap-2"><PenLine size={17} />Mark up</button>}
              <button type="button" aria-label="Close" className="w-11 h-11 rounded-full bg-white/15 text-white flex items-center justify-center"><X size={20} /></button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>, document.body)}
      {mark && <Markup src={`/api/files/${mark.id}`} name={mark.name} onClose={() => setMark(null)} onSave={async (f) => { await upload([f], mark.label ? `${typeOf(mark.label)} · marked`.slice(0, 60) : ''); toast('Marked copy saved; the original is kept') }} />}
      <Modal open={!!del} onClose={() => setDel(null)} title="Delete this file?" footer={<><Button onClick={() => setDel(null)}>Keep</Button><Button variant="danger" onClick={() => del && void remove(del)}>Delete</Button></>}>
        <p className="text-[14px] text-ink-2">{del?.name} will be removed from {patientName}'s record. This can't be undone.</p>
      </Modal>
    </Card>
  )
}
