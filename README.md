# Phaseline

Nick Garcia's private freelance project tracker. Clients send updates through a
simple webform (no login). An optional AI step turns plain language into tasks.
Only Nick can sign in to the dashboard. Phaseline sends no email: clients see a
confirmation screen, and each client's private link also shows a read-only
progress report.

Phaseline started life as Harbix, a church help-desk app. The conversion is
happening in stages; see the plan linked from the project thread.

## Stack

React 19 + Vite, hosted on Vercel, with serverless functions in `api/`.
Firebase Firestore, Auth (Google sign-in) and Storage.
Anthropic API for the AI step.

## Environment variables

Client (Vite):

| Variable | Purpose |
| --- | --- |
| `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_ID`, `VITE_FIREBASE_APP_ID` | Firebase web config |
| `VITE_OWNER_EMAIL` | The one Google account allowed to sign in |

Server (Vercel):

| Variable | Purpose |
| --- | --- |
| `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` | Firebase Admin service account |
| `OWNER_EMAIL` | Same as `VITE_OWNER_EMAIL`, checked by owner-only endpoints |
| `ANTHROPIC_API_KEY` | AI drafts panels from letters with Claude Haiku (optional: without it, letters still save and drafting is off) |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | Push alerts to the owner's devices (optional: without them, alerts are off). See below |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Rate limiting on public endpoints (optional) |

## Data model

| Collection | Fields |
| --- | --- |
| `clients` | `name`, `contactName`, `color` (cover ink), `linkToken` (private client link), `active`, `notes`, `createdAt`, `updatedAt` |
| `projects` | `clientId`, `name`, `issueNo`, `tagline`, `stage` (`script` → `pencils` → `inks` → `colors` → `letters` → `onstands`), `createdAt`, `updatedAt` |
| `submissions` | Letters from clients: `clientId`, `clientName`, `projectId`, `projectName`, `fromName`, `message`, `status` (`new` / `read` / `archived`), `source`, `ai` (`status`, `drafts`, `model`, `error`, `at`), `createdAt`, `updatedAt` |
| `draftUsage` | Server only. Automatic drafts used today, per client (`day`, `count`). Caps AI cost at 20 a day per client; later letters still save and can be drafted by hand |
| `pushDevices` | Server only. Browsers the owner turned push alerts on in: `endpoint`, `keys`, `label`, `savedAt` |
| `panels` | Tasks from accepted drafts: `clientId`, `projectId`, `title`, `details`, `type` (`change` / `bug` / `content` / `question`), `urgency` (`low` / `normal` / `urgent`), `status` (`todo` / `doing` / `blocked` / `done`), `visibleToClient`, `sourceLetterId`, `createdAt`, `updatedAt` |

Each client's private link is `/c/<linkToken>`. It shows where their projects
stand and has a "Send an update" form. The page talks only to the API:

| Endpoint | Purpose |
| --- | --- |
| `GET /api/client?token=` | Client name and project stages for an active client link |
| `POST /api/submit` | Saves an update as a letter (honeypot + rate limit), then pushes an alert to the owner and drafts panels in the background |
| `POST /api/draft-panels` | Owner only. Drafts (or redrafts) panels for one letter: the "Draft panels" button |
| `GET`/`POST /api/push` | Owner only. Turns push alerts on or off for one device, and sends it a test |

The API needs the Firebase Admin env vars. Vite doesn't run `api/`, so
`npm run dev` sends `/api` requests to the live site (https://harbix.vercel.app).
Set `API_PROXY` to use another deployment. Previews won't work, because
they're behind Vercel's login.

## Push alerts

A new letter, or a client's answer to a follow-up question, sends a push
notification to every device the owner turned alerts on in (New mail, "Alerts
on this device"). Clicking it opens the letter. Each device can hide the
client's words ("Show what the client wrote"), for a lock screen. Installed
as an app, Phaseline shows the unread count on its icon where the browser
supports it. It's standard Web Push: `api/_lib/push.js` sends, `public/sw.js`
shows.

Set up once: run `npx web-push generate-vapid-keys`, add the pair to Vercel as
`VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY`, and redeploy. Keep the private key
out of the repo. If you replace the pair, each device picks up the new key
the next time it opens the dashboard; until then its alerts don't arrive.
On an iPhone, add Phaseline to the Home Screen first and turn alerts on there.

## Security rules

`firestore.rules` and `storage.rules` allow only the owner to read or change
data, and deny any collection that has no rule of its own. The owner's Google email is written into both files; if it ever changes,
update both along with the env vars, then deploy with
`firebase deploy --only firestore:rules,storage`.

## Develop

```sh
npm install
npm run dev
```
