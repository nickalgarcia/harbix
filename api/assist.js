// api/assist.js
// POST /api/assist   (owner only, Bearer Firebase ID token)
//   { action: "pull-list", auto? }         → { ok, text, cached }
//   { action: "recap", clientId, auto? }   → { ok, text, cached }
//   { action: "paste", clientId, text }    → { ok, suggestion }
// auto: the page is asking because it has no summary yet; an existing one
// is returned as-is, so two tabs can't both pay for it.
// Nothing here changes a panel: summaries are saved for the owner to read,
// and the paste suggestion goes back to the browser to confirm.

import { getAdminDb, verifyOwner } from "./_lib/admin.js";
import { rateLimited }             from "./_lib/ratelimit.js";
import { pullListSummary, clientRecap, pasteSuggestion, MAX_PASTE } from "./_lib/assist.js";

// Room for one slow Claude call plus its retry.
export const config = { maxDuration: 60 };

const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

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
  if (await rateLimited(`assist:${owner.uid}`, 30, 60)) return res.status(429).json({ error: "rate_limited" });

  const { action, clientId, auto, text } = req.body || {};
  const byClient = action === "recap" || action === "paste";
  if (byClient && (typeof clientId !== "string" || !ID_RE.test(clientId))) return res.status(400).json({ error: "bad_client" });

  try {
    const db = getAdminDb();
    if (action === "pull-list") {
      const out = await pullListSummary(db, { auto: auto === true });
      return res.status(200).json({ ok: true, text: out.text, cached: out.cached });
    }
    if (action === "recap") {
      const out = await clientRecap(db, clientId, { auto: auto === true });
      return res.status(200).json({ ok: true, text: out.text, cached: out.cached });
    }
    if (action === "paste") {
      const pasted = typeof text === "string" ? text.trim() : "";
      if (!pasted) return res.status(400).json({ error: "text_required" });
      if (pasted.length > MAX_PASTE) return res.status(400).json({ error: "text_too_long" });
      const suggestion = await pasteSuggestion(db, clientId, pasted);
      return res.status(200).json({ ok: true, suggestion });
    }
    return res.status(400).json({ error: "bad_action" });
  } catch (err) {
    if (err.code === "not_found") return res.status(404).json({ error: "not_found" });
    if (err.code === "ai_failed" || err.code === "ai_off") return res.status(502).json({ error: err.code });
    console.error(`assist ${action} failed:`, err.message);
    return res.status(500).json({ error: "server_error" });
  }
}
