// api/submit-files.js
// POST /api/submit-files  { token, letterId }
// Called by the client page once its uploads for a letter are done (or
// failed). Checks which files really arrived, marks each "ready" or
// "missing", and starts the AI drafting. Safe to call twice: only the first
// call checks and drafts.

import { FieldValue }                from "firebase-admin/firestore";
import { waitUntil }                 from "@vercel/functions";
import { getAdminDb, getAdminBucket } from "./_lib/admin.js";
import { findClientByToken }         from "./_lib/clientLink.js";
import { rateLimited, clientIP }     from "./_lib/ratelimit.js";
import { autoDraft }                 from "./_lib/draftPanels.js";
import { checkUploads }              from "./_lib/storage.js";

// Covers the background drafting too: waitUntil shares this limit.
export const config = { maxDuration: 60 };

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "method_not_allowed" });

  if (await rateLimited(`submit-files:${clientIP(req)}`, 10, 60)) {
    return res.status(429).json({ error: "rate_limited" });
  }

  const { token, letterId } = req.body || {};
  if (typeof letterId !== "string" || !/^[A-Za-z0-9]{1,64}$/.test(letterId)) {
    return res.status(400).json({ error: "bad_letter" });
  }

  try {
    const db     = getAdminDb();
    const client = await findClientByToken(db, token);
    if (!client) return res.status(404).json({ error: "not_found" });

    const ref  = db.collection("submissions").doc(letterId);
    const snap = await ref.get();
    // Someone else's letter looks the same as no letter.
    if (!snap.exists || snap.data().clientId !== client.id) return res.status(404).json({ error: "not_found" });

    const count = (list) => ({
      ready:   list.filter(a => a.status === "ready").length,
      missing: list.filter(a => a.status === "missing").length,
    });

    if (snap.data().filesCheckedAt) {
      return res.status(200).json({ ok: true, ...count(snap.data().attachments || []) });
    }

    const checked = await checkUploads(getAdminBucket(), snap.data().attachments || []);

    // Only the first call saves and drafts.
    const first = await db.runTransaction(async tx => {
      const fresh = await tx.get(ref);
      if (!fresh.exists || fresh.data().filesCheckedAt) return false;
      tx.update(ref, { attachments: checked, filesCheckedAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() });
      return true;
    });

    if (first && process.env.ANTHROPIC_API_KEY) {
      waitUntil(autoDraft(db, letterId, client.id, { ask: true }));
    }
    return res.status(200).json({ ok: true, ...count(checked) });
  } catch (err) {
    console.error("submit-files failed:", err.message);
    return res.status(500).json({ error: "check_failed" });
  }
}
