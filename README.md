# Sahaj: clinic app for physiotherapists

A clinic management app for physiotherapy clinics in India.

- **Live app** (needs a login): the Worker serves the front end and an API on Cloudflare, with data in a D1 database.
- **Demo mode**: where there is no API (for example the hosted preview), the app runs on sample data with a setup screen.

## Deploying

Cloudflare Workers Builds deploys every push to `main` (`npm run build`, then `npx wrangler deploy`). `wrangler.jsonc` binds the D1 database `sahaj-db` as `DB` and serves `/api/*` from `worker/index.ts`.

## Testing

```bash
pip install playwright && playwright install chromium   # once
bash tests/run-local.sh
```

Runs `tests/e2e_full.py` (25 steps) against a fresh local database and a local server; it never touches live data. It drives the app like a person: signs in, types letter by letter into every form, runs a full session, checks out, reloads, uploads files, books, bills, opens reports, changes settings, adds staff, tests offline saving, the patient's exercise link, front-desk restrictions and the phone layout. Screenshots of any failed step go to `tests/shots/`. Run it before every push.

## Roles

| Role | Can |
| --- | --- |
| Owner | Everything, including settings, team and reports |
| Physiotherapist | Patients, sessions, exercise plans, bookings, bills, files |
| Front desk | Patients, bookings, reminders, bills, files. No session notes, settings, team or reports |

The server enforces these; the app only hides what a role cannot use.

## WhatsApp reminders

See [docs/whatsapp-reminders.md](docs/whatsapp-reminders.md). Without the WhatsApp secrets, reminders are sent by hand from the Today screen.

## Adding a clinic login

```bash
node scripts/create-user.mjs "doctor@example.com" "Dr. Full Name" "Clinic Name"
```

It prints SQL (run it in Cloudflare: Storage & Databases → D1 → sahaj-db → Console) and a temporary password. The doctor must choose their own password at first sign-in.

## Database changes

Schema lives in `migrations/` (0001 base tables, 0002 patient plan links, 0003 staff switch-off, reminders, job runs). Apply new files with `npx wrangler d1 migrations apply sahaj-db --remote`.

## Run it

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # production build in dist/
```

Needs Node 20 or later.

## Stack

- React 19 + TypeScript, built with Vite
- Tailwind CSS 3. The accent colour is a CSS variable (`--accent`), set from the clinic type.
- Zustand for state (`src/lib/store.ts`)
- Motion (motion.dev) for animations; charts and instruments are hand-drawn SVG
- lucide-react icons

## Where things are

| Path | What it holds |
| --- | --- |
| `src/lib/data.ts` | Sample data and configuration: clinic types, exercise library, patients, appointments, packages, bills |
| `src/lib/store.ts` | App state and every action (sign in, start session, finish and bill, book, add patient, and so on) |
| `src/lib/sync.ts` | Saves changes to the server in the background, keeps them on the device while offline |
| `src/lib/api.ts` | API client; decides between live and demo mode |
| `worker/index.ts` | The API: login, sessions, clinic records, audit log |
| `src/pages/Login.tsx` | Sign-in and first-login password screens |
| `src/components/Figure.tsx` | Animated exercise figures: start and end pose for every exercise |
| `src/pages/PatientPlan.tsx` | The patient's personal exercise page (`/?plan=<token>`), opened from WhatsApp |
| `src/lib/plan.ts` | WhatsApp message and personal link for an exercise plan |
| `src/pages/Reports.tsx` | Owner-only reports: income, payment methods, packages, dues, busiest times |
| `src/components/Team.tsx` | Team (add staff, roles, switch off, reset password) and Your account |
| `src/components/PatientFiles.tsx` | X-rays, reports and photos per patient |
| `src/components/Reminders.tsx` | Tomorrow's reminders on Today, and reminder settings |
| `worker/files.ts`, `worker/reminders.ts` | File storage (Workers KV) and the daily WhatsApp reminder job |
| `src/components/ui.tsx` | Design system: Button, Chip, Card, Stepper, Switch, Modal, Segmented, and others |
| `src/components/Art.tsx` | Drawn illustrations, clinic-type icons and the clickable body map |
| `src/components/Shell.tsx` | Sidebar, mobile bottom bar, top bar (search, sync status, AI switch), toasts |
| `src/components/Dialogs.tsx` | Ctrl K search, booking dialog, new-patient dialog |
| `src/pages/*` | Onboarding, Today, Session (physio and consult), Patients and patient profile, Calendar, Billing, Settings |

## Next steps towards the real product

1. Replace `data.ts` and the store actions with API calls to the Spring Boot backend. Keep the store's action names as the contract.
2. Add IndexedDB storage and an outbox for offline mode. The top-bar "Offline" toggle already counts unsynced changes.
3. Route the AI features (dictation, exercise progression, summaries, Hindi sheets) through the AI gateway, each behind its per-clinic switch.
4. Add login and roles for owner, physio and front desk.
