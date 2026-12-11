# Sahaj: clinic app (front end)

A clinic management app for physiotherapy clinics in India. This is the front end only: it runs on sample data and has no backend yet.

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
| `src/lib/store.ts` | App state and every action (start session, finish and bill, book, add patient, and so on) |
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
