const ITER = 100_000

export const DUMMY_HASH = 'pbkdf2$100000$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'

export async function hashPassword(password: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const bits = await pbkdf2(password, salt, ITER)
  return `pbkdf2$${ITER}$${b64(salt)}$${b64(bits)}`
}

export async function verifyPassword(password: string, stored: string) {
  const [alg, it, saltB64, hashB64] = stored.split('$')
  if (alg !== 'pbkdf2') return false
  const bits = await pbkdf2(password, unb64(saltB64), Number(it))
  return timingSafeEqual(bits, unb64(hashB64))
}

async function pbkdf2(password: string, salt: Uint8Array, iterations: number) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits'])
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256))
}

export async function sha256(s: string) {
  return b64(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))))
}

function timingSafeEqual(a: Uint8Array, b: Uint8Array) {
  if (a.length !== b.length) return false
  let d = 0
  for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i]
  return d === 0
}

/** Easy-to-type temporary password, e.g. "stride-knee-4821". */
export function tempPassword() {
  const words = ['knee', 'stride', 'flex', 'reach', 'steady', 'balance', 'motion', 'lift', 'stretch', 'core', 'calm', 'spring', 'ankle', 'spine']
  const r = crypto.getRandomValues(new Uint32Array(3))
  return `${words[r[0] % words.length]}-${words[r[1] % words.length]}-${1000 + (r[2] % 9000)}`
}

export const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u))
export const b64url = (u: Uint8Array) => b64(u).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
export const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
