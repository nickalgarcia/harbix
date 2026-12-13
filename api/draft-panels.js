// api/draft-panels.js
// POST /api/draft-panels  { letterId }   (owner only, Bearer Firebase ID token)
// Asks Claude to (re)draft panels for one letter. Used by the "Draft panels"
// button on the Letters page when drafting failed or the letter predates AI.

import { getAdminDb, verifyOwner } from "./_lib/admin.js";
import { draftPanelsForLetter }  from "./_lib/draftPanels.js";
import { rateLimited }           from "./_lib/ratelimit.js";

// Room for one slow Claude call plus its retry.
export const config = { maxDuration: 60 };

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "method_not_allowed" });

  let owner;
  try {
    owner = await verifyOwner(req);
  } catch (err) {
    return res.status(err.status || 401).json({ error: "unauthorized" });
  }

  if (!process.env.ANTHROPIC_API_KEY) return res.status(503).json({ error: "ai_off" });
  if (await rateLimited(`draft:${owner.uid}`, 20, 60)) return res.status(429).json({ error: "rate_limited" });

  const { letterId } = req.body || {};
  if (typeof letterId !== "string" || !/^[A-Za-z0-9]{1,64}$/.test(letterId)) {
    return res.status(400).json({ error: "bad_letter" });
  }

  try {
    const db = getAdminDb();
    const ai = await draftPanelsForLetter(db, letterId);
    if (!ai) return res.status(404).json({ error: "not_found" });
    const count = ai.drafts.filter(d => d.state === "pending").length;
    return res.status(200).json({ ok: true, status: ai.status, count });
  } catch (err) {
    console.error("draft-panels failed:", err.message);
    return res.status(500).json({ error: "draft_failed" });
  }
}
