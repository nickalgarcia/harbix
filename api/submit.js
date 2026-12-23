// api/submit.js
// POST /api/submit  { token, projectId?, pageId?, fromName?, message, files?, website? }
// Saves a client's update as a "letter" in the submissions collection.
// The link token identifies the client; the client never writes to
// Firestore directly. `website` is a honeypot: humans never fill it.
//
// files: [{ name, type, size, purpose }] the client is about to upload.
// The letter is saved first, with each file marked "uploading", and the
// response carries one signed upload URL per file. The browser uploads
// them, then calls /api/submit-files, which checks them and starts the AI
// drafting. Without files, drafting starts here.
//
// Every saved letter also pushes an alert to the owner's devices (_lib/push.js).

import { FieldValue }                        from "firebase-admin/firestore";
import { waitUntil }                         from "@vercel/functions";
import { getAdminDb, getAdminBucket }        from "./_lib/admin.js";
import { findClientByToken, projectsForClient } from "./_lib/clientLink.js";
import { rateLimited, clientIP }             from "./_lib/ratelimit.js";
import { autoDraft }                         from "./_lib/draftPanels.js";
import { notifyNewLetter }                   from "./_lib/push.js";
import { cleanFileList, newAttachments, uploadTargets } from "./_lib/storage.js";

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

  const { token, projectId, pageId, fromName, message, files, website } = req.body || {};

  // Bots fill every field. Pretend it worked and save nothing.
  if (typeof website === "string" && website.trim() !== "") {
    return res.status(200).json({ ok: true, uploads: [] });
  }

  if (typeof message !== "string" || message.trim().length === 0) {
    return res.status(400).json({ error: "message_required" });
  }
  if (message.length > MAX_MESSAGE) {
    return res.status(400).json({ error: "message_too_long" });
  }
  const checked = cleanFileList(files);
  if (checked.error) return res.status(400).json({ error: checked.error });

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

    // The page has to be one of that project's pages. Its name is copied
    // onto the letter, so renaming the page later doesn't change the letter.
    let page = null;
    if (pageId) {
      page = (Array.isArray(project?.pages) ? project.pages : []).find(p => p?.id === pageId) || null;
      if (!page) return res.status(400).json({ error: "unknown_page" });
    }

    const ref = db.collection("submissions").doc();
    let attachments = newAttachments(ref.id, checked.files);

    // Sign the uploads before saving, so a Storage problem can't leave the
    // letter waiting on files that can never arrive. If signing fails, the
    // letter still saves, without files, and the client is told.
    let uploads = [];
    let filesFailed = false;
    if (attachments.length) {
      try {
        uploads = await uploadTargets(getAdminBucket(), attachments);
      } catch (err) {
        console.error("submit: couldn't sign uploads:", err.message);
        attachments = [];
        filesFailed = true;
      }
    }

    const aiOn = !!process.env.ANTHROPIC_API_KEY;
    await ref.set({
      clientId:    client.id,
      clientName:  client.name || "",
      projectId:   project?.id || null,
      projectName: project?.name || null,
      pageId:      page ? page.id : null,
      pageName:    page ? String(page.name || "").slice(0, 80) : null,
      fromName:    typeof fromName === "string" ? fromName.trim().slice(0, MAX_NAME) : "",
      message:     message.trim(),
      attachments,
      status:      "new",
      source:      "form",
      ai:          aiOn ? { status: "pending", drafts: [] } : null,
      createdAt:   FieldValue.serverTimestamp(),
      updatedAt:   FieldValue.serverTimestamp(),
    });

    // Push an alert to the owner's devices. In the background too, so a slow
    // push service never holds up the client's confirmation.
    waitUntil(notifyNewLetter(db, {
      id: ref.id, clientId: client.id, clientName: client.name, projectName: project?.name,
      message, fileCount: attachments.length,
    }));

    // Draft panels after the client gets their confirmation. waitUntil keeps
    // the function alive on Vercel; the client never waits on the AI. With
    // files, /api/submit-files starts it once they're in.
    if (aiOn && attachments.length === 0) {
      waitUntil(autoDraft(db, ref.id, client.id, { ask: true }));
    }

    return res.status(200).json({ ok: true, id: ref.id, uploads, filesFailed });
  } catch (err) {
    console.error("submit failed:", err.message);
    return res.status(500).json({ error: "save_failed" });
  }
}
