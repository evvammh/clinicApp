// Sahaj service worker: lets the app be installed, and opens a "you're offline" shell instead of the
// browser's error page when there is no internet. It never caches clinic data (/api) and always asks
// the network first, so a new version of Sahaj shows up as soon as it is deployed.
const SHELL = 'sahaj-shell-v2'
const ASSETS = 'sahaj-assets'
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(['/', '/icon-192.png'])).then(() => self.skipWaiting()))
})
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== SHELL && k !== ASSETS).map((k) => caches.delete(k)))).then(() => self.clients.claim()))
})
self.addEventListener('fetch', (e) => {
  const req = e.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== location.origin || url.pathname.startsWith('/api/')) return
  // The app's own files have their content in their names, so a kept copy is never out of date
  if (url.pathname.startsWith('/assets/')) {
    e.respondWith(caches.open(ASSETS).then(async (c) => {
      const hit = await c.match(req)
      if (hit) return hit
      const res = await fetch(req)
      if (res.ok) { await c.put(req, res.clone()); const keys = await c.keys(); for (const k of keys.slice(0, Math.max(0, keys.length - 40))) await c.delete(k) }
      return res
    }))
    return
  }
  if (req.mode !== 'navigate') return
  e.respondWith(
    fetch(req).then((res) => {
      if (res.ok && url.pathname === '/') caches.open(SHELL).then((c) => c.put('/', res.clone()))
      return res
    }).catch(() => caches.match('/').then((r) => r || new Response('<!doctype html><meta name=viewport content="width=device-width"><body style="font:16px system-ui;padding:40px;text-align:center;color:#334">You are offline. Sahaj will open when the internet is back.</body>', { headers: { 'Content-Type': 'text/html' } })))
  )
})
