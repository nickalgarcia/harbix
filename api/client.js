// api/client.js
// GET /api/client?token=<linkToken>
// Public, read-only: what a client sees on their private page. Only safe,
// client-facing fields leave the server (no notes, no internal data):
// their projects, the panels they're allowed to see with a status, their
// own recent letters that are still being looked at, what Nick is waiting
// on from them, and this week's update once Nick has published it.

import { getAdminDb }                        from "./_lib/admin.js";
import { findClientByToken, projectsForClient, statusForClient, pagesForClient } from "./_lib/clientLink.js";
import { rateLimited, clientIP }             from "./_lib/ratelimit.js";

function publishedBlurb(client) {
  const text = typeof client.blurb?.text === "string" ? client.blurb.text.trim().slice(0, 1200) : "";
  const at   = client.blurb?.publishedAt?.toDate?.();
  return text && at ? { text, publishedAt: at.toISOString() } : null;
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "GET") return res.status(405).json({ error: "method_not_allowed" });

  if (await rateLimited(`client:${clientIP(req)}`, 60, 60)) {
    return res.status(429).json({ error: "rate_limited" });
  }

  try {
    const db     = getAdminDb();
    const client = await findClientByToken(db, req.query?.token);
    if (!client) return res.status(404).json({ error: "not_found" });

    const [projects, status] = await Promise.all([
      projectsForClient(db, client.id),
      statusForClient(db, client.id),
    ]);
    return res.status(200).json({
      client:   { name: client.name || "", contactName: client.contactName || "" },
      projects: projects.map(p => ({
        id: p.id, name: p.name || "", issueNo: p.issueNo || null, tagline: p.tagline || "", stage: p.stage || "script",
        // For the "Which page?" picker: names only. Paths, URLs, platform
        // and notes stay on the server.
        pages: pagesForClient(p),
      })),
      items:    status.items,
      received: status.received,
      needs:    status.needs,
      // This week's update, once Nick has approved and published it.
      blurb:    publishedBlurb(client),
    });
  } catch (err) {
    console.error("client lookup failed:", err.message);
    return res.status(500).json({ error: "server_error" });
  }
}
