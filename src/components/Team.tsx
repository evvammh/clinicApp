import clsx from 'clsx'
import { Copy, KeyRound, Plus, Power, UserPlus } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { api } from '../lib/api'
import { useApp } from '../lib/store'
import { Avatar, Badge, Button, Card, CardTitle, Field, Input, Modal, Segmented, Select } from './ui'

interface Member { id: string; email: string; name: string; role: 'owner' | 'physio' | 'desk'; active: number; mustChange: number; lastLogin: string | null }
/** 'physio' is the clinical role: a physiotherapist in a physio clinic, a doctor elsewhere. */
const clinicalName = () => (useApp.getState().clinic.type === 'physio' ? 'Physiotherapist' : 'Doctor')
const roleName = (r: string) => ({ owner: 'Owner', physio: clinicalName(), desk: 'Front desk' } as Record<string, string>)[r] ?? r
const CAN: Record<string, string> = {
  physio: 'Patients, sessions, exercise plans, bookings and bills.',
  desk: 'Registering patients, bookings, reminders, bills and files. No session notes, settings or reports.',
}

/** The message to send a new colleague their login. */
function loginMessage(name: string, email: string, temp: string, clinic: string) {
  return `Hello ${name.split(' ')[0]}, your Sahaj login for ${clinic}:\n${location.origin}\nEmail: ${email}\nTemporary password: ${temp}\nYou'll choose your own password when you sign in.`
}

export function TeamSettings() {
  const { user, clinic, toast } = useApp()
  const [team, setTeam] = useState<Member[] | null>(null)
  const [adding, setAdding] = useState(false)
  const [shown, setShown] = useState<{ name: string; email: string; temp: string } | null>(null)
  const load = () => api<{ team: Member[] }>('team').then((r) => setTeam(r.team)).catch(() => setTeam([]))
  useEffect(() => { void load() }, [])

  const patch = async (m: Member, body: Record<string, unknown>, done: string) => {
    try {
      const r = await api<{ tempPassword?: string }>(`team/${m.id}`, { method: 'PATCH', body })
      if (r.tempPassword) setShown({ name: m.name, email: m.email, temp: r.tempPassword })
      else toast(done)
      await load()
    } catch (e) { toast(e instanceof Error ? e.message : 'Could not update', 'info') }
  }

  return (
    <Card>
      <div id="set-team" className="scroll-mt-24" />
      <CardTitle sub="Each person signs in with their own email and sees only what their role allows" right={<Button size="sm" onClick={() => setAdding(true)}><Plus size={15} />Add staff</Button>}>Team</CardTitle>
      {!team ? <div className="h-16 shimmer rounded-[14px]" /> : (
        <ul className="flex flex-col divide-y divide-line">
          {team.map((m) => {
            const me = m.id === user?.id
            return (
              <li key={m.id} className={clsx('flex flex-wrap items-center gap-3 py-3', !m.active && 'opacity-60')}>
                <Avatar name={m.name} size={40} />
                <div className="flex-1 min-w-[180px]">
                  <div className="text-[14px] font-semibold">{m.name}{me && <span className="text-ink-3 font-normal"> (you)</span>}</div>
                  <div className="text-[12.5px] text-ink-3">{m.email}</div>
                </div>
                {!m.active ? <Badge>Switched off</Badge> : m.mustChange ? <Badge tone="warn">Not signed in yet</Badge> : <Badge tone="good">Active</Badge>}
                {me || m.role === 'owner' ? <Badge tone="accent">{roleName(m.role)}</Badge> : (
                  <Select aria-label={`Role for ${m.name}`} value={m.role} onChange={(e) => void patch(m, { role: e.target.value }, 'Role changed')} className="!h-9 !text-[13px] !rounded-[11px]">
                    <option value="physio">{clinicalName()}</option><option value="desk">Front desk</option>
                  </Select>
                )}
                {!me && m.role !== 'owner' && (
                  <div className="flex gap-1">
                    <Button size="sm" variant="ghost" title="Give a new temporary password" onClick={() => void patch(m, { resetPassword: true }, '')}><KeyRound size={15} /></Button>
                    <Button size="sm" variant="ghost" title={m.active ? 'Switch off this login' : 'Switch on'} onClick={() => void patch(m, { active: !m.active }, m.active ? `${m.name} can no longer sign in` : `${m.name} can sign in again`)}><Power size={15} /></Button>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
      <AddStaff open={adding} onClose={() => setAdding(false)} onAdded={(n, e, t) => { setAdding(false); setShown({ name: n, email: e, temp: t }); void load() }} />
      <Modal open={!!shown} onClose={() => setShown(null)} title="Send this login"
        footer={<><Button onClick={() => { void navigator.clipboard?.writeText(loginMessage(shown!.name, shown!.email, shown!.temp, clinic.name)).then(() => toast('Copied')) }}><Copy size={15} />Copy</Button><Button variant="primary" onClick={() => setShown(null)}>Done</Button></>}>
        {shown && (
          <div className="flex flex-col gap-3">
            <p className="text-[14px] text-ink-2">Send this to {shown.name.split(' ')[0]}. The temporary password is shown only now; they'll choose their own when they sign in.</p>
            <pre className="whitespace-pre-wrap text-[13.5px] bg-ink/[.05] rounded-[14px] p-4 font-sans">{loginMessage(shown.name, shown.email, shown.temp, clinic.name)}</pre>
          </div>
        )}
      </Modal>
    </Card>
  )
}

function AddStaff({ open, onClose, onAdded }: { open: boolean; onClose: () => void; onAdded: (name: string, email: string, temp: string) => void }) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<'physio' | 'desk'>('desk')
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => { if (open) { setName(''); setEmail(''); setRole('desk'); setErr(null) } }, [open])
  const submit = async (e?: FormEvent) => {
    e?.preventDefault()
    setBusy(true); setErr(null)
    try { const r = await api<{ tempPassword: string }>('team', { method: 'POST', body: { name: name.trim(), email: email.trim(), role } }); onAdded(name.trim(), email.trim().toLowerCase(), r.tempPassword) }
    catch (x) { setErr(x instanceof Error ? x.message : 'Could not add') }
    setBusy(false)
  }
  return (
    <Modal open={open} onClose={onClose} title="Add staff"
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" disabled={busy || name.trim().length < 2 || !email.includes('@')} onClick={() => void submit()}><UserPlus size={16} />Add and get login</Button></>}>
      <form className="flex flex-col gap-4" onSubmit={submit}>
        <Field label="Full name"><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Pooja Sharma" /></Field>
        <Field label="Email (used to sign in)"><Input type="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
        <div className="flex flex-col gap-1.5">
          <span className="text-[12.5px] font-semibold text-ink-2">Role</span>
          <Segmented size="md" value={role} onChange={setRole} options={[{ value: 'desk', label: 'Front desk' }, { value: 'physio', label: clinicalName() }]} />
          <span className="text-[12.5px] text-ink-3">{CAN[role]}</span>
        </div>
        {err && <p role="alert" className="text-[13.5px] text-bad-ink bg-bad-bg rounded-[12px] px-3.5 py-2.5">{err}</p>}
      </form>
    </Modal>
  )
}

/** Every role: own details and password. */
export function AccountSettings() {
  const { user, signOut, toast } = useApp()
  const [cur, setCur] = useState('')
  const [next, setNext] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  if (!user) return null
  const save = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setErr(null)
    try { await api('password', { method: 'POST', body: { current: cur, next } }); setCur(''); setNext(''); toast('Password changed. Other devices were signed out.') }
    catch (x) { setErr(x instanceof Error ? x.message : 'Could not change') }
    setBusy(false)
  }
  return (
    <Card>
      <div id="set-account" className="scroll-mt-24" />
      <CardTitle sub={`${user.email} · ${roleName(user.role)}`} right={<Button size="sm" variant="ghost" onClick={() => void signOut()}><Power size={15} />Sign out</Button>}>Your account</CardTitle>
      <form className="grid sm:grid-cols-[1fr_1fr_auto] gap-3 items-end" onSubmit={save}>
        <input type="email" autoComplete="username" value={user.email} readOnly hidden />
        <Field label="Current password"><Input type="password" autoComplete="current-password" value={cur} onChange={(e) => setCur(e.target.value)} /></Field>
        <Field label="New password (10+ characters)"><Input type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} /></Field>
        <Button type="submit" disabled={busy || !cur || next.length < 10}>Change</Button>
      </form>
      {err && <p role="alert" className="mt-3 text-[13.5px] text-bad-ink">{err}</p>}
    </Card>
  )
}
