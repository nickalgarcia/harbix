// api/push.js
// Push alerts for the owner's devices (owner only, Bearer Firebase ID token).
// GET  /api/push                                    → { ok, key }   the public key to subscribe with
// POST /api/push  { action: "on", subscription, label, preview }   save this device
//                                                         (preview: false hides the client's words)
//                 { action: "off", endpoint }             forget this device
//                 { action: "test", endpoint }            send this device a test
// The alerts themselves go out from /api/submit (a new letter) and
// /api/follow-up (an answer to the follow-up question).

import { getAdminDb, verifyOwner } from "./_lib/admin.js";
import { rateLimited }             from "./_lib/ratelimit.js";
import { pushKey, cleanSubscription, saveDevice, removeDevice, sendTest } from "./_lib/push.js";

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "GET" && req.method !== "POST") return res.status(405).json({ error: "method_not_allowed" });

  let owner;
  try {
    owner = await verifyOwner(req);
  } catch (err) {
    return res.status(err.status || 401).json({ error: "unauthorized" });
  }

  const key = pushKey();
  if (!key) return res.status(503).json({ error: "push_off" });
  if (req.method === "GET") return res.status(200).json({ ok: true, key });

  if (await rateLimited(`push:${owner.uid}`, 20, 60)) return res.status(429).json({ error: "rate_limited" });

  const { action, subscription, endpoint, label, preview } = req.body || {};
  const needsEndpoint = action === "off" || action === "test";
  if (needsEndpoint && (typeof endpoint !== "string" || !endpoint)) return res.status(400).json({ error: "bad_endpoint" });

  try {
    const db = getAdminDb();
    if (action === "on") {
      const sub = cleanSubscription(subscription);
      if (!sub) return res.status(400).json({ error: "bad_subscription" });
      await saveDevice(db, sub, typeof label === "string" ? label.trim().slice(0, 60) : "", preview !== false);
      return res.status(200).json({ ok: true });
    }
    if (action === "off") {
      await removeDevice(db, endpoint);
      return res.status(200).json({ ok: true });
    }
    if (action === "test") {
      const result = await sendTest(db, endpoint);
      if (result === "gone")   return res.status(410).json({ error: "device_gone" });
      if (result === "failed") return res.status(502).json({ error: "push_failed" });
      return res.status(200).json({ ok: true });
    }
    return res.status(400).json({ error: "bad_action" });
  } catch (err) {
    console.error(`push ${action} failed:`, err.message);
    return res.status(500).json({ error: "server_error" });
  }
}
