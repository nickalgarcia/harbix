// src/TalkToClient.jsx
// Two parts of the panel drawer about talking to the client:
//
//   WaitingOnClient  on a blocked panel: what the owner needs from the
//                    client (written for them) and a switch that puts it on
//                    their page under "We need from you".
//   MessageDraft     on a done or blocked panel: the AI drafts a message to
//                    the client ("it's done", "here's what I need", or a
//                    nudge after NUDGE_DAYS). Copy only: nothing is sent.
//                    After a nudge, "Sent it" logs a note and restarts the
//                    nudge clock.

import { useEffect, useState } from "react";
import { doc, collection, increment, serverTimestamp, updateDoc, writeBatch } from "firebase/firestore";
import { Hourglass, Sparkles, RotateCcw, X, Mail, MessageSquare } from "lucide-react";
import { db } from "./firebase";
import { B, FONT } from "./theme";
import { label, input, btnLine, btnInk } from "./ui";
import { assist } from "./data";
import { waitingAsk, daysSinceAsked, nudgeDue, NUDGE_DAYS, todayISO } from "./catalog";
import CopyButton from "./CopyButton";

const small = { minHeight: 36, padding: "0 12px", fontSize: 12 };
const MAX_ASK = 300;

function shortDay(t) {
  const d = t?.toDate?.();
  if (!d) return "";
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric", ...(d.getFullYear() !== new Date().getFullYear() ? { year: "numeric" } : {}) });
}

async function tryWrite(what, fn) {
  try { await fn(); return true; }
  catch (e) {
    console.error(`${what} failed:`, e);
    window.alert(`Couldn't ${what}. Try again.`);
    return false;
  }
}

// ── Waiting on client ─────────────────────────────────────────
// onDirty(on): typed-but-unsaved ask, so closing the drawer asks first.
export function WaitingOnClient({ panel, client, onDirty }) {
  const on    = !!panel.waitingSince;
  const saved = panel.waitingOn || "";
  const [ask, setAsk]   = useState(saved);
  const [busy, setBusy] = useState(false);
  const typed = ask.trim() !== saved.trim();
  useEffect(() => { onDirty?.(typed); }, [typed, onDirty]);
  useEffect(() => () => onDirty?.(false), [onDirty]);

  const write = async (what, fields) => {
    setBusy(true);
    const ok = await tryWrite(what, () => updateDoc(doc(db, "panels", panel.id), { ...fields, updatedAt: serverTimestamp() }));
    setBusy(false);
    return ok;
  };
  const flip = () => on
    ? write("stop waiting on the client", { waitingSince: null, nudgedAt: null })
    : write("start waiting on the client", { waitingOn: ask.trim().slice(0, MAX_ASK), waitingSince: serverTimestamp(), nudgedAt: null });
  const saveAsk = (e) => {
    e.preventDefault();
    if (!ask.trim()) return;
    write("save what you need", { waitingOn: ask.trim().slice(0, MAX_ASK) });
  };

  const days = daysSinceAsked(panel);
  const due  = nudgeDue(panel);
  const canTurnOn = !!ask.trim();

  return (
    <section aria-label="Waiting on client" style={{ background: B.newsprint, borderLeft: `6px solid ${B.streetlight}`, padding: "12px 14px", display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <Hourglass size={18} aria-hidden="true" />
        <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 2 }}>
          <span style={{ fontWeight: 700, fontSize: 14 }}>Waiting on {client.name}</span>
          <span style={{ fontSize: 13, color: B.textSub, lineHeight: 1.4 }}>
            {on
              ? <>On their page under “We need from you” since {shortDay(panel.waitingSince) || "today"}.{panel.nudgedAt ? ` Last nudged ${shortDay(panel.nudgedAt)}.` : ""}</>
              : canTurnOn ? "Switch it on to show this on their page." : "Write what you need, then switch it on to show it on their page."}
          </span>
        </div>
        {on && days !== null && (
          <span style={{ fontFamily: FONT.lettering, fontWeight: 700, fontSize: 11, letterSpacing: "0.06em", textTransform: "uppercase", whiteSpace: "nowrap", padding: "2px 7px", borderRadius: 2,
            background: due ? B.streetlight : B.white, color: B.text, border: `1.5px solid ${B.streetlight}` }}>
            {due ? "Nudge due" : days === 0 ? (panel.nudgedAt ? "Nudged today" : "Asked today") : `${days} ${days === 1 ? "day" : "days"}`}
          </span>
        )}
        <button type="button" role="switch" aria-checked={on} aria-label="Waiting on client" onClick={flip} disabled={busy || (!on && !canTurnOn)}
          style={{ position: "relative", width: 52, height: 30, flexShrink: 0, borderRadius: 15, border: `2px solid ${B.text}`, background: on ? B.text : B.white,
            cursor: busy || (!on && !canTurnOn) ? "not-allowed" : "pointer", padding: 0, opacity: !on && !canTurnOn ? 0.5 : 1 }}>
          <span aria-hidden="true" style={{ position: "absolute", top: 3, left: on ? 25 : 3, width: 20, height: 20, borderRadius: "50%", background: on ? B.streetlight : B.text, transition: "left 0.15s ease" }} />
        </button>
      </div>
      <form onSubmit={saveAsk} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <span style={label}>What you need from them · {client.name} sees this</span>
          <textarea value={ask} onChange={e => setAsk(e.target.value)} maxLength={MAX_ASK} rows={2} disabled={busy}
            placeholder="The login for your email provider, so the contact form can send."
            style={{ ...input, resize: "vertical", lineHeight: 1.45 }} />
        </label>
        <span style={{ fontSize: 12, color: B.textSub, lineHeight: 1.4 }}>Written for the client. It shows on their page even if this panel is hidden (the title stays hidden).</span>
        {on && typed && (
          <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
            <button type="button" style={{ ...btnLine, ...small }} disabled={busy} onClick={() => setAsk(saved)}>Undo</button>
            <button type="submit" style={{ ...btnInk, ...small }} disabled={busy || !ask.trim()}>{busy ? "Saving…" : "Save"}</button>
          </div>
        )}
      </form>
    </section>
  );
}

// ── A message to the client (copy only) ───────────────────────
const ERRORS = {
  ai_off:       "AI is off. Add ANTHROPIC_API_KEY to turn it on.",
  rate_limited: "Too many AI requests in a minute. Try again shortly.",
  wrong_status: "The panel changed. Try again.",
};

export function MessageDraft({ panel, client }) {
  const done = panel.status === "done";
  const due  = nudgeDue(panel);
  const who  = client.contactName || client.name;
  const [kind, setKind]   = useState(null); // the draft on screen: done | blocked | nudge
  const [text, setText]   = useState("");
  const [busy, setBusy]   = useState("");   // the kind being drafted, or "sent"
  const [error, setError] = useState("");

  const draft = async (k) => {
    setBusy(k);
    setError("");
    try {
      const out = await assist({ action: "message", panelId: panel.id, kind: k });
      setKind(k);
      setText(out.text);
    } catch (e) {
      setError(ERRORS[e.message] || "Couldn't write a draft. Try again.");
    }
    setBusy("");
  };
  const discard = () => { setKind(null); setText(""); setError(""); };

  // Log the nudge on the panel and restart the nudge clock.
  const sent = async (source) => {
    setBusy("sent");
    const batch = writeBatch(db);
    batch.set(doc(collection(db, "panels", panel.id, "notes")), {
      source, date: todayISO(), body: `Nudge sent:\n${text.trim()}`.slice(0, 4000), createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, "panels", panel.id), { nudgedAt: serverTimestamp(), noteCount: increment(1), updatedAt: serverTimestamp() });
    const ok = await tryWrite("log the nudge", () => batch.commit());
    setBusy("");
    if (ok) discard();
  };

  const working = !!busy;
  const drafting = (k) => busy === k ? "Writing…" : null;

  return (
    <section aria-label="Message to the client" style={{ background: B.white, border: `1px solid ${B.border}`, padding: "12px 14px", display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
        <span style={{ ...label, color: B.text }}>Message to {who}</span>
        <span style={{ fontSize: 13, color: B.textSub, lineHeight: 1.4 }}>
          {done ? "Let them know it's done." : due ? `It's been ${NUDGE_DAYS}+ days since you asked. A short nudge?` : "Tell them what you need to keep going."} Nothing is sent: copy it into your own email or text.
        </span>
      </div>

      {!kind && (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {done && (
            <button type="button" style={{ ...btnInk, ...small }} disabled={working} onClick={() => draft("done")}>
              <Sparkles size={14} aria-hidden="true" />{drafting("done") || "Draft a “done” message"}
            </button>
          )}
          {!done && due && (
            <button type="button" style={{ ...btnInk, ...small }} disabled={working} onClick={() => draft("nudge")}>
              <Sparkles size={14} aria-hidden="true" />{drafting("nudge") || "Draft a nudge"}
            </button>
          )}
          {!done && (
            <button type="button" style={{ ...(due ? btnLine : btnInk), ...small }} disabled={working} onClick={() => draft("blocked")}>
              <Sparkles size={14} aria-hidden="true" />{drafting("blocked") || (waitingAsk(panel) ? "Draft the ask" : "Draft a message")}
            </button>
          )}
        </div>
      )}

      {kind && (
        <>
          <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <span style={label}>{kind === "nudge" ? "Nudge" : kind === "done" ? "“Done” message" : "The ask"} · edit before copying</span>
            <textarea value={text} onChange={e => setText(e.target.value)} rows={6} maxLength={1200} disabled={working}
              style={{ ...input, resize: "vertical", lineHeight: 1.5 }} />
          </label>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            <CopyButton text={text.trim()} style={small} disabled={working} />
            <button type="button" style={{ ...btnLine, ...small }} disabled={working} onClick={() => draft(kind)}>
              <RotateCcw size={14} aria-hidden="true" />{drafting(kind) || "Redo"}
            </button>
            <button type="button" style={{ ...btnLine, ...small }} disabled={working} onClick={discard}>
              <X size={14} aria-hidden="true" />Discard
            </button>
          </div>
          {kind === "nudge" && (
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", borderTop: `1px solid ${B.border}`, paddingTop: 10 }}>
              <span style={{ fontSize: 13, color: B.textSub, flex: "1 1 200px", lineHeight: 1.4 }}>Sent it? Log it as a note and restart the {NUDGE_DAYS}-day clock.</span>
              <button type="button" style={{ ...btnLine, ...small }} disabled={working || !text.trim()} onClick={() => sent("email")}><Mail size={14} aria-hidden="true" />{busy === "sent" ? "Saving…" : "Sent by email"}</button>
              <button type="button" style={{ ...btnLine, ...small }} disabled={working || !text.trim()} onClick={() => sent("text")}><MessageSquare size={14} aria-hidden="true" />Sent by text</button>
            </div>
          )}
        </>
      )}

      {error && <div role="alert" style={{ fontSize: 14, color: B.redText }}>{error}</div>}
    </section>
  );
}
