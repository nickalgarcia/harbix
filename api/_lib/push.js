// api/_lib/push.js
// Push notifications to the owner's own devices (standard Web Push, no
// Firebase Messaging). Each browser the owner turns alerts on in is one doc
// in pushDevices, written here with the Admin SDK only: the Firestore rules
// have no match for it, so nothing can read it from the browser.
//
// Two alerts: a new letter (from /api/submit) and a client's answer to the
// follow-up question (from /api/follow-up). Each carries the unread count
// for the app icon's badge. A device can hide previews: its alerts then say
// who it's from, never the client's words (for a lock screen).
//
// Off until VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY are set. Make the pair
// once with `npx web-push generate-vapid-keys`. After changing it, each
// device subscribes again the next time it opens the dashboard (src/push.js);
// until then its alerts are refused.

import { createHash }  from "node:crypto";
import { FieldValue }  from "firebase-admin/firestore";
import { sendNotification } from "web-push";

const TTL_SECONDS = 3 * 24 * 3600; // a sleeping laptop still gets it within three days
const TIMEOUT_MS  = 10_000;
const MAX_SNIPPET = 140;

export function pushKey() {
  return (process.env.VAPID_PRIVATE_KEY && process.env.VAPID_PUBLIC_KEY) || null;
}

// Push services want a contact for the sender. The site's address does the
// job without handing them the owner's email.
function vapidDetails() {
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL || "harbix.vercel.app";
  return {
    subject:    `https://${host}`,
    publicKey:  process.env.VAPID_PUBLIC_KEY,
    privateKey: process.env.VAPID_PRIVATE_KEY,
  };
}

const deviceRef = (db, endpoint) =>
  db.collection("pushDevices").doc(createHash("sha256").update(endpoint).digest("hex"));

// The browser's PushSubscription as plain JSON, or null if it isn't one.
export function cleanSubscription(sub) {
  const { endpoint, keys } = sub || {};
  const isKey = (k) => typeof k === "string" && /^[A-Za-z0-9_-]{10,200}={0,2}$/.test(k);
  if (typeof endpoint !== "string" || endpoint.length > 1000 || !URL.canParse(endpoint)) return null;
  if (new URL(endpoint).protocol !== "https:") return null;
  if (!isKey(keys?.p256dh) || !isKey(keys?.auth)) return null;
  return { endpoint, keys: { p256dh: keys.p256dh, auth: keys.auth } };
}

// preview: false hides the client's words in this device's alerts.
export function saveDevice(db, subscription, label, preview = true) {
  return deviceRef(db, subscription.endpoint).set({ ...subscription, label, preview: preview !== false, savedAt: FieldValue.serverTimestamp() });
}

export function removeDevice(db, endpoint) {
  return deviceRef(db, endpoint).delete();
}

// Sends one notification to one device: "sent", "gone" (the browser dropped
// the subscription, so its doc is removed) or "failed".
async function sendTo(ref, device, payload) {
  try {
    await sendNotification(
      { endpoint: device.endpoint, keys: device.keys },
      JSON.stringify(payload),
      { vapidDetails: vapidDetails(), TTL: TTL_SECONDS, urgency: "high", timeout: TIMEOUT_MS },
    );
    return "sent";
  } catch (err) {
    if (err.statusCode === 404 || err.statusCode === 410) {
      await ref.delete();
      return "gone";
    }
    console.error(`push to ${device.label || "a device"} failed:`, err.statusCode || "", err.message);
    return "failed";
  }
}

// One line of the client's words, cut by character so an emoji is never
// split in half.
function snippet(text) {
  const line  = String(text || "").replace(/\s+/g, " ").trim();
  const chars = Array.from(line);
  return chars.length > MAX_SNIPPET ? `${chars.slice(0, MAX_SNIPPET).join("").trimEnd()}…` : line;
}

// Unread letters (status "new") from clients that still exist: the same
// count as the dashboard's New mail, for the badge on the app icon. null
// if it can't be counted, which leaves the badge as it is.
async function unreadCount(db) {
  try {
    const [letters, clients] = await Promise.all([
      db.collection("submissions").where("status", "==", "new").select("clientId").get(),
      db.collection("clients").select().get(),
    ]);
    const ids = new Set(clients.docs.map(d => d.id));
    return letters.docs.filter(d => ids.has(d.get("clientId"))).length;
  } catch (err) {
    console.error("push: couldn't count unread letters:", err.message);
    return null;
  }
}

// Sends an alert about one letter to every device. text is the client's
// words, left out on devices that hide previews. Never throws: a push
// problem must not look like a failed submission or answer.
async function notifyAll(db, { title, text, hidden, letterId, clientId }, what) {
  if (!pushKey()) return;
  try {
    const [snap, badge] = await Promise.all([db.collection("pushDevices").get(), unreadCount(db)]);
    if (snap.empty) return;
    const base = {
      title,
      tag:   `letter-${letterId}`, // an answer replaces its letter's alert
      url:   `/box/${encodeURIComponent(clientId)}/letters?letter=${encodeURIComponent(letterId)}`,
      clientId,
      letterId,
      ...(badge === null ? {} : { badge }),
    };
    await Promise.all(snap.docs.map(d => {
      const device = d.data();
      return sendTo(d.ref, device, { ...base, body: device.preview === false ? hidden : text });
    }));
  } catch (err) {
    console.error(`push for ${what} failed:`, err.message);
  }
}

export function notifyNewLetter(db, { id, clientId, clientName, projectName, message, fileCount }) {
  const files = fileCount ? ` (${fileCount} ${fileCount === 1 ? "file" : "files"})` : "";
  return notifyAll(db, {
    title:  `New letter from ${clientName || "a client"}`,
    text:   `${projectName ? `${projectName}: ` : ""}${snippet(message)}${files}`,
    hidden: `${projectName ? `${projectName}. ` : ""}Open Phaseline to read it.`,
    letterId: id,
    clientId,
  }, "new letter");
}

// The client answered the AI's follow-up question on their letter.
export function notifyFollowUpAnswer(db, { id, clientId, clientName, answer }) {
  return notifyAll(db, {
    title:  `${clientName || "A client"} answered your question`,
    text:   `“${snippet(answer)}”`,
    hidden: "Open Phaseline to read it.",
    letterId: id,
    clientId,
  }, "follow-up answer");
}

// The "Send a test" button: this device only.
export async function sendTest(db, endpoint) {
  const ref  = deviceRef(db, endpoint);
  const snap = await ref.get();
  if (!snap.exists) return "gone";
  return sendTo(ref, snap.data(), {
    title: "Alerts are on",
    body:  "New letters from your clients will show up like this.",
    tag:   "test",
    url:   "/",
  });
}
