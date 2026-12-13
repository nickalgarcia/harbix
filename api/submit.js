// api/submit.js
// POST /api/submit  { token, projectId?, fromName?, message, website? }
// Saves a client's update as a "letter" in the submissions collection.
// The link token identifies the client; the client never writes to
// Firestore directly. `website` is a honeypot: humans never fill it.

import { FieldValue }                        from "firebase-admin/firestore";
import { waitUntil }                         from "@vercel/functions";
import { getAdminDb }                        from "./_lib/admin.js";
import { findClientByToken, projectsForClient } from "./_lib/clientLink.js";
import { rateLimited, clientIP }             from "./_lib/ratelimit.js";
import { autoDraft }                         from "./_lib/draftPanels.js";

const MAX_MESSAGE = 4000;
const MAX_NAME    = 100;

// Covers the background drafting too: waitUntil shares this limit.
export const config = { maxDuration: 60 };

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "method_not_allowed" });

  if (await rateLimited(`submit:${clientIP(req)}`, 5, 60)) {
    return res.status(429).json({ error: "rate_limited" });
  }

  const { token, projectId, fromName, message, website } = req.body || {};

  // Bots fill every field. Pretend it worked and save nothing.
  if (typeof website === "string" && website.trim() !== "") {
    return res.status(200).json({ ok: true });
  }

  if (typeof message !== "string" || message.trim().length === 0) {
    return res.status(400).json({ error: "message_required" });
  }
  if (message.length > MAX_MESSAGE) {
    return res.status(400).json({ error: "message_too_long" });
  }

  try {
    const db     = getAdminDb();
    const client = await findClientByToken(db, token);
    if (!client) return res.status(404).json({ error: "not_found" });

    let project = null;
    if (projectId) {
      const projects = await projectsForClient(db, client.id);
      project = projects.find(p => p.id === projectId) || null;
      if (!project) return res.status(400).json({ error: "unknown_project" });
    }

    const ref = await db.collection("submissions").add({
      clientId:    client.id,
      clientName:  client.name || "",
      projectId:   project?.id || null,
      projectName: project?.name || null,
      fromName:    typeof fromName === "string" ? fromName.trim().slice(0, MAX_NAME) : "",
      message:     message.trim(),
      status:      "new",
      source:      "form",
      ai:          process.env.ANTHROPIC_API_KEY ? { status: "pending", drafts: [] } : null,
      createdAt:   FieldValue.serverTimestamp(),
      updatedAt:   FieldValue.serverTimestamp(),
    });

    // Draft panels after the client gets their confirmation. waitUntil keeps
    // the function alive on Vercel; the client never waits on the AI.
    if (process.env.ANTHROPIC_API_KEY) {
      waitUntil(autoDraft(db, ref.id, client.id));
    }

    return res.status(200).json({ ok: true, id: ref.id });
  } catch (err) {
    console.error("submit failed:", err.message);
    return res.status(500).json({ error: "save_failed" });
  }
}
