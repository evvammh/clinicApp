// Putting Sahaj on the home screen (or the laptop's desktop) as an app icon.
// Chrome and Edge (Android, Windows, Mac) offer a one-tap install through `beforeinstallprompt`;
// iPhones and iPads can only do it from Safari's Share menu, so there we show the two taps instead.
import { useEffect, useState } from 'react'

interface InstallEvent extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }
let deferred: InstallEvent | null = null
const listeners = new Set<() => void>()
const tell = () => listeners.forEach((f) => f())

/** Started once from main.tsx, as early as possible: the browser sends its offer only once per page. */
export function watchInstall() {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e as InstallEvent; tell() })
  window.addEventListener('appinstalled', () => { deferred = null; try { localStorage.setItem('sahaj.installed', '1') } catch { /* ignore */ } tell() })
  if ('serviceWorker' in navigator && import.meta.env.PROD) {
    window.addEventListener('load', () => { void navigator.serviceWorker.register('/sw.js').catch(() => { /* still works as a website */ }) })
  }
}

export const isStandalone = () =>
  typeof matchMedia !== 'undefined' && (matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true)
const isIos = () => /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
const isPhone = () => /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)

export type InstallWay = 'installed' | 'prompt' | 'ios' | 'ios-other-browser' | 'menu'

/** How Sahaj can be put on this device right now. */
export function useInstall() {
  const [, bump] = useState(0)
  useEffect(() => { const f = () => bump((n) => n + 1); listeners.add(f); return () => { listeners.delete(f) } }, [])
  const ios = isIos()
  const way: InstallWay = isStandalone() ? 'installed'
    : deferred ? 'prompt'
    : ios ? (/CriOS|FxiOS|EdgiOS/i.test(navigator.userAgent) ? 'ios-other-browser' : 'ios')
    : 'menu'
  const install = async () => {
    if (!deferred) return false
    const e = deferred
    await e.prompt()
    const { outcome } = await e.userChoice
    deferred = null; tell()
    return outcome === 'accepted'
  }
  return { way, phone: isPhone(), install }
}
