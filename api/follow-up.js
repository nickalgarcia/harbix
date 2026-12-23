// api/follow-up.js
// The one follow-up question the AI may ask about a vague letter, shown on
// the client's confirmation screen right after they send.
//
// GET  /api/follow-up?token=<linkToken>&letterId=<id>
//   { status: "pending" }            drafting hasn't finished; ask again soon
//   { status: "ask", question }      show the question
//   { status: "none" }               nothing to ask (or already answered)
// POST /api/follow-up  { token, letterId, answer }  or  { token, letterId, skip: true }
//   Saves the answer on the same letter (followUp.answer), puts the letter
//   back in New mail, alerts the owner's devices, and redrafts its panels
//   with the answer in mind.
//
// The link token identifies the client, and only their own letters answer.
// One answer per letter, within a few hours of sending.

import { FieldValue }            from "firebase-admin/firestore";
import { waitUntil }             from "@vercel/functions";
import { getAdminDb }            from "./_lib/admin.js";
import { findClientByToken }     from "./_lib/clientLink.js";
import { rateLimited, clientIP } from "./_lib/ratelimit.js";
import { autoDraft }             from "./_lib/draftPanels.js";
import { notifyFollowUpAnswer }  from "./_lib/push.js";

const MAX_ANSWER = 1000;
const ASK_HOURS  = 3;

// Covers the background redraft too: waitUntil shares this limit.
export const config = { maxDuration: 60 };

const LETTER_RE = /^[A-Za-z0-9]{1,64}$/;
const tooOld = (letter) => {
  const sent = letter.createdAt?.toMillis?.();
  return !sent || Date.now() - sent > ASK_HOURS * 3600_000;
};
const open = (f) => !!f?.question && !f.answer && !f.skipped;

// The letter, if it's this token's client's. Someone else's letter looks
// the same as no letter.
async function findLetter(db, token, letterId) {
  if (typeof letterId !== "string" || !LETTER_RE.test(letterId)) return { error: [400, "bad_letter"] };
  const client = await findClientByToken(db, token);
  if (!client) return { error: [404, "not_found"] };
  const ref  = db.collection("submissions").doc(letterId);
  const snap = await ref.get();
  if (!snap.exists || snap.data().clientId !== client.id) return { error: [404, "not_found"] };
  return { client, ref, letter: snap.data() };
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method === "GET")  return check(req, res);
  if (req.method === "POST") return answer(req, res);
  return res.status(405).json({ error: "method_not_allowed" });
}

async function check(req, res) {
  if (await rateLimited(`follow-up:${clientIP(req)}`, 60, 60)) return res.status(429).json({ error: "rate_limited" });
  try {
    const found = await findLetter(getAdminDb(), req.query?.token, req.query?.letterId);
    if (found.error) return res.status(found.error[0]).json({ error: found.error[1] });
    const { letter } = found;
    if (tooOld(letter)) return res.status(200).json({ status: "none" });
    if (open(letter.followUp)) return res.status(200).json({ status: "ask", question: letter.followUp.question });
    if (letter.ai?.status === "pending" && !letter.followUp) return res.status(200).json({ status: "pending" });
    return res.status(200).json({ status: "none" });
  } catch (err) {
    console.error("follow-up check failed:", err.message);
    return res.status(500).json({ error: "server_error" });
  }
}

async function answer(req, res) {
  if (await rateLimited(`follow-up-answer:${clientIP(req)}`, 10, 60)) return res.status(429).json({ error: "rate_limited" });

  const { token, letterId, answer: raw, skip } = req.body || {};
  const skipping = skip === true;
  // Keep line breaks; drop other control characters.
  const text = typeof raw === "string" ? raw.replace(/[^\P{Cc}\n]/gu, "").trim() : "";
  if (!skipping && !text) return res.status(400).json({ error: "answer_required" });
  if (text.length > MAX_ANSWER) return res.status(400).json({ error: "answer_too_long" });

  try {
    const db    = getAdminDb();
    const found = await findLetter(db, token, letterId);
    if (found.error) return res.status(found.error[0]).json({ error: found.error[1] });
    const { client, ref } = found;
    const aiOn = !!process.env.ANTHROPIC_API_KEY;

    const outcome = await db.runTransaction(async tx => {
      const letter = (await tx.get(ref)).data();
      if (!open(letter.followUp)) return "closed";
      if (tooOld(letter)) return "too_late";
      if (skipping) {
        tx.update(ref, { "followUp.skipped": true, updatedAt: FieldValue.serverTimestamp() });
        return "skipped";
      }
      const update = {
        "followUp.answer":     text,
        "followUp.answeredAt": FieldValue.serverTimestamp(),
        updatedAt:             FieldValue.serverTimestamp(),
      };
      // New information: back to New mail, unless it was archived.
      if (letter.status !== "archived") update.status = "new";
      if (aiOn) update.ai = { ...(letter.ai || { drafts: [] }), status: "pending", at: FieldValue.serverTimestamp() };
      tx.update(ref, update);
      return "answered";
    });

    if (outcome === "closed")   return res.status(409).json({ error: "already_answered" });
    if (outcome === "too_late") return res.status(409).json({ error: "too_late" });
    if (outcome === "answered") {
      // The answer's what Nick was waiting on: alert him, in the background.
      waitUntil(notifyFollowUpAnswer(db, { id: ref.id, clientId: client.id, clientName: client.name, answer: text }));
      if (aiOn) waitUntil(autoDraft(db, ref.id, client.id));
    }
    return res.status(200).json({ ok: true });
  } catch (err) {
    console.error("follow-up answer failed:", err.message);
    return res.status(500).json({ error: "save_failed" });
  }
}
