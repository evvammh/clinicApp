// "Add Sahaj to this phone" / "Install Sahaj on this computer": an app icon, so nobody has to look for the link.
import { MonitorDown, PlusSquare, Share, Smartphone, X } from 'lucide-react'
import { useState } from 'react'
import { useInstall } from '../lib/install'
import { useApp } from '../lib/store'
import { Button, Card, CardTitle, Modal } from './ui'

const HIDE = 'sahaj.installHide'
const hidden = () => { try { return localStorage.getItem(HIDE) === '1' } catch { return false } }

/** The two taps on an iPhone or iPad, where there is no install button. */
function IosSteps({ open, onClose, otherBrowser }: { open: boolean; onClose: () => void; otherBrowser: boolean }) {
  return (
    <Modal open={open} onClose={onClose} title="Add Sahaj to your home screen" footer={<Button variant="primary" onClick={onClose}>Got it</Button>}>
      {otherBrowser ? (
        <p className="text-[14.5px]">On iPhone this works from <strong>Safari</strong>. Open this page in Safari, sign in, and come back here.</p>
      ) : (
        <ol className="flex flex-col gap-4 text-[14.5px]">
          <li className="flex gap-3 items-start"><span className="w-8 h-8 rounded-full grad text-white font-bold flex items-center justify-center shrink-0">1</span><span>Tap the <strong>Share</strong> button <Share size={16} className="inline -mt-1 text-accent-ink" aria-label="Share" /> at the bottom of Safari (at the top on an iPad).</span></li>
          <li className="flex gap-3 items-start"><span className="w-8 h-8 rounded-full grad text-white font-bold flex items-center justify-center shrink-0">2</span><span>Scroll down and tap <strong>Add to Home Screen</strong> <PlusSquare size={16} className="inline -mt-1 text-accent-ink" aria-hidden="true" />, then <strong>Add</strong>.</span></li>
          <li className="flex gap-3 items-start"><span className="w-8 h-8 rounded-full bg-ink/[.06] font-bold flex items-center justify-center shrink-0">✓</span><span>Open Sahaj from the new icon and sign in once. After that it opens straight away.</span></li>
        </ol>
      )}
    </Modal>
  )
}

function useAct() {
  const { way, phone, install } = useInstall()
  const toast = useApp((s) => s.toast)
  const [steps, setSteps] = useState(false)
  const act = async () => {
    if (way === 'prompt') { if (await install()) toast(phone ? 'Sahaj is on your home screen' : 'Sahaj is installed on this computer') }
    else setSteps(true)
  }
  const label = phone ? 'Add Sahaj to this phone' : 'Install Sahaj on this computer'
  const modal = <IosSteps open={steps} onClose={() => setSteps(false)} otherBrowser={way === 'ios-other-browser'} />
  return { way, phone, act, label, modal }
}

/** On Today, until it is done or closed: only where the browser can actually do it. */
export function InstallCard() {
  const { way, phone, act, label, modal } = useAct()
  const [gone, setGone] = useState(hidden)
  if (gone || (way !== 'prompt' && way !== 'ios' && way !== 'ios-other-browser')) return null
  const close = () => { try { localStorage.setItem(HIDE, '1') } catch { /* ignore */ } setGone(true) }
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-[20px] border border-accent/25 bg-accent/[.05] p-4">
      <span className="w-11 h-11 rounded-[13px] grad text-white flex items-center justify-center shrink-0">{phone ? <Smartphone size={20} /> : <MonitorDown size={20} />}</span>
      <div className="flex-1 min-w-[200px]">
        <div className="text-[14.5px] font-semibold">Open Sahaj with one tap</div>
        <div className="text-[13px] text-ink-3">{phone ? 'Put a Sahaj icon on your home screen, so there is no link to look for.' : 'Put a Sahaj icon on your desktop and taskbar, so there is no link to look for.'}</div>
      </div>
      <Button variant="primary" onClick={() => void act()}>{label}</Button>
      <button type="button" onClick={close} aria-label="Not now" className="w-9 h-9 rounded-full flex items-center justify-center text-ink-3 hover:bg-ink/[.06]"><X size={16} /></button>
      {modal}
    </div>
  )
}

/** In Settings, always: the same, plus what to do when the browser does not offer it. */
export function InstallSettings() {
  const { way, phone, act, label, modal } = useAct()
  return (
    <Card><div id="set-install" className="scroll-mt-24" />
      <CardTitle sub="A Sahaj icon that opens the app straight away. It is the same Sahaj, updates by itself and takes almost no space.">Sahaj icon on this device</CardTitle>
      {way === 'installed'
        ? <p className="text-[14px] text-good-ink font-semibold">Sahaj is installed here. You are using it now.</p>
        : way === 'menu'
          ? <p className="text-[14px] text-ink-2">{phone
              ? <>In Chrome, tap the <strong>⋮</strong> menu, then <strong>Add to Home screen</strong> or <strong>Install app</strong>.</>
              : <>In Chrome or Edge, click the install icon at the right end of the address bar, or open the <strong>⋮</strong> menu and choose <strong>Install Sahaj</strong>.</>}</p>
          : <Button variant="primary" onClick={() => void act()}>{phone ? <Smartphone size={16} /> : <MonitorDown size={16} />}{label}</Button>}
      {modal}
    </Card>
  )
}
