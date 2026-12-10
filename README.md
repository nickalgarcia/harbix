# Phaseline

Nick Garcia's private freelance project tracker. Clients send updates through a
simple webform (no login). An optional AI step turns plain language into tasks.
Only Nick can sign in to the dashboard. The only email sent is a confirmation to
the client that their submission was received, or that something went wrong.

Phaseline started life as Harbix, a church help-desk app. The conversion is
happening in stages; see the plan linked from the project thread.

## Stack

React 19 + Vite, hosted on Vercel, with serverless functions in `api/`.
Firebase Firestore, Auth (Google sign-in) and Storage. Resend for email.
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
| `ANTHROPIC_API_KEY` | AI step |
| `RESEND_API_KEY`, `RESEND_FROM`, `RESEND_REPLY_TO` | Client confirmation emails |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Rate limiting on public endpoints (optional) |

## Security rules

`firestore.rules` and `storage.rules` allow only the owner to read or change
data. The owner's Google email is written into both files; if it ever changes,
update both along with the env vars, then deploy with
`firebase deploy --only firestore:rules,storage`.

## Develop

```sh
npm install
npm run dev
```
