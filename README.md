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
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Rate limiting on public endpoints (optional) |

## Data model

| Collection | Fields |
| --- | --- |
| `clients` | `name`, `contactName`, `color` (cover ink), `linkToken` (private client link), `active`, `notes`, `createdAt`, `updatedAt` |
| `projects` | `clientId`, `name`, `issueNo`, `tagline`, `stage` (`script` → `pencils` → `inks` → `colors` → `letters` → `onstands`), `createdAt`, `updatedAt` |
| `submissions` | Letters from clients: `clientId`, `clientName`, `projectId`, `projectName`, `fromName`, `message`, `status` (`new` / `read` / `archived`), `source`, `ai` (`status`, `drafts`, `model`, `error`, `at`), `createdAt`, `updatedAt` |
| `draftUsage` | Server only. Automatic drafts used today, per client (`day`, `count`). Caps AI cost at 20 a day per client; later letters still save and can be drafted by hand |
| `panels` | Tasks from accepted drafts: `clientId`, `projectId`, `title`, `details`, `type` (`change` / `bug` / `content` / `question`), `urgency` (`low` / `normal` / `urgent`), `status` (`todo` / `doing` / `blocked` / `done`), `visibleToClient`, `sourceLetterId`, `createdAt`, `updatedAt` |

Each client's private link is `/c/<linkToken>`. It shows where their projects
stand and has a "Send an update" form. The page talks only to the API:

| Endpoint | Purpose |
| --- | --- |
| `GET /api/client?token=` | Client name and project stages for an active client link |
| `POST /api/submit` | Saves an update as a letter (honeypot + rate limit), then drafts panels in the background |
| `POST /api/draft-panels` | Owner only. Drafts (or redrafts) panels for one letter: the "Draft panels" button |

The API needs the Firebase Admin env vars. Vite doesn't run `api/`, so
`npm run dev` sends `/api` requests to the live site (https://harbix.vercel.app).
Set `API_PROXY` to use another deployment. Previews won't work, because
they're behind Vercel's login.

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
