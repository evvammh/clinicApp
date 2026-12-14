// Prints the SQL to create a clinic and its first login.
// Usage: node scripts/create-user.mjs "<email>" "<Full name>" "<Clinic name>" [temporary-password] [--admin]
// --admin creates the Sahaj admin login instead: it opens the admin console (clinics, plans,
// payments) and never sees any clinic's patients. Clinic logins are then created from the console.
// Then run the SQL in Cloudflare (D1 > sahaj-db > Console), or:
//   npx wrangler d1 execute sahaj-db --remote --command "<the SQL>"
// The person is asked to choose their own password at first sign-in.
import { pbkdf2Sync, randomBytes, randomUUID } from 'node:crypto'

const args = process.argv.slice(2)
const admin = args.includes('--admin')
const [email, name, clinic, given] = args.filter((a) => a !== '--admin')
if (!email || !name || !clinic) {
  console.error('Usage: node scripts/create-user.mjs "<email>" "<Full name>" "<Clinic name>" [temporary-password]')
  process.exit(1)
}
const words = ['knee', 'stride', 'flex', 'reach', 'steady', 'balance', 'motion', 'lift', 'stretch', 'core', 'calm', 'spring']
const pick = () => words[randomBytes(1)[0] % words.length]
const temp = given ?? `${pick()}-${pick()}-${randomBytes(2).readUInt16BE() % 9000 + 1000}`
const salt = randomBytes(16)
const hash = pbkdf2Sync(temp, salt, 100000, 32, 'sha256')
const stored = `pbkdf2$100000$${salt.toString('base64')}$${hash.toString('base64')}`
const q = (s) => `'${String(s).replace(/'/g, "''")}'`
const clinicId = 'c_' + randomUUID().slice(0, 8)
const userId = 'u_' + randomUUID().slice(0, 8)
const data = JSON.stringify(admin ? { internal: true } : { doctor: name, city: '', phone: '', reg: '' })

console.log(`INSERT INTO clinics (id, name, type, data) VALUES (${q(clinicId)}, ${q(clinic)}, 'physio', ${q(data)});
INSERT INTO users (id, clinic_id, email, name, role, password_hash, must_change, superadmin) VALUES (${q(userId)}, ${q(clinicId)}, ${q(email.toLowerCase())}, ${q(name)}, 'owner', ${q(stored)}, 1, ${admin ? 1 : 0});`)
console.error(`\nTemporary password for ${email}: ${temp}`)
