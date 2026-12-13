import { FlaskConical, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { isSample } from '../lib/sample'
import { useApp } from '../lib/store'
import { Button, Modal } from './ui'

/** Shown while sample patients exist; removes all of them after a confirmation. */
export function SampleBanner() {
  const { patients, removeSample, mode, user } = useApp()
  const [ask, setAsk] = useState(false)
  const n = patients.filter((p) => isSample(p.id)).length
  if (mode !== 'app' || n === 0 || user?.role !== 'owner') return null
  return (
    <>
      <div className="flex flex-wrap items-center gap-3 rounded-[18px] border border-dashed border-accent/50 bg-accent/[.05] px-4 py-3">
        <span className="w-9 h-9 rounded-[12px] grad text-white flex items-center justify-center flex-none"><FlaskConical size={17} /></span>
        <p className="flex-1 min-w-[220px] text-[13.5px] text-ink-2"><b className="text-ink">{n} sample patients</b> are here so you can try everything: sessions, charts, packages and bills. Your own patients sit alongside them.</p>
        <Button size="sm" onClick={() => setAsk(true)}><Trash2 size={15} />Remove sample patients</Button>
      </div>
      <Modal open={ask} onClose={() => setAsk(false)} title="Remove sample patients?"
        footer={<><Button onClick={() => setAsk(false)}>Keep them</Button><Button variant="danger" onClick={() => { setAsk(false); removeSample() }}>Remove {n} sample patients</Button></>}>
        <p className="text-[14px] text-ink-2">This removes the {n} patients tagged Sample, with their sessions, appointments and bills. Patients you added yourself are not touched. This can't be undone.</p>
      </Modal>
    </>
  )
}
