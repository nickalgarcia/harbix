// src/WeeklyUpdate.jsx
// "This week": the short update at the top of the client's page. The AI
// drafts it on request from only what the client can already see (their
// visible requests and what's needed from them); the owner edits it and
// publishes it. Nothing reaches the client until "Publish to their page".
// It stays up, with its date, until replaced or taken down. "Update due"
// shows once BLURB_DUE_DAYS have passed since the last one.
//
// Stored on the client: clients/{id}.blurb = { text, publishedAt }.

import { useState } from "react";
import { doc, serverTimestamp, updateDoc } from "firebase/firestore";
import { Newspaper, Sparkles, Pencil, Send, EyeOff, X } from "lucide-react";
import { db } from "./firebase";
import { B, FONT } from "./theme";
import { label, input, btnInk, btnLine, btnBrand } from "./ui";
import { assist } from "./data";
import { blurbDue, MAX_BLURB } from "./catalog";
import { timeAgo } from "./time";

const small = { minHeight: 36, padding: "0 12px", fontSize: 12 };

const ERRORS = {
  ai_off:       "AI is off. Add ANTHROPIC_API_KEY to turn it on, or write it yourself.",
  rate_limited: "Too many AI requests in a minute. Try again shortly.",
};

export default function WeeklyUpdate({ client }) {
  const posted = client.blurb?.text ? client.blurb : null;
  const due = blurbDue(client);
  const [text, setText]   = useState(null); // null: not editing
  const [busy, setBusy]   = useState("");   // "draft" | "publish" | "remove"
  const [error, setError] = useState("");

  const draft = async () => {
    setBusy("draft");
    setError("");
    try {
      const out = await assist({ action: "blurb", clientId: client.id });
      setText(out.text);
    } catch (e) {
      setError(ERRORS[e.message] || "Couldn't write a draft. Try again, or write it yourself.");
    }
    setBusy("");
  };

  const write = async (what, blurb) => {
    try {
      await updateDoc(doc(db, "clients", client.id), { blurb, updatedAt: serverTimestamp() });
      return true;
    } catch (e) {
      console.error(`${what} failed:`, e);
      setError(`Couldn't ${what}. Try again.`);
      return false;
    }
  };
  const publish = async (e) => {
    e.preventDefault();
    const t = (text || "").trim();
    if (!t) return;
    setBusy("publish");
    setError("");
    if (await write("publish it", { text: t.slice(0, MAX_BLURB), publishedAt: serverTimestamp() })) setText(null);
    setBusy("");
  };
  const remove = async () => {
    if (!window.confirm(`Take this week's update off ${client.name}'s page?`)) return;
    setBusy("remove");
    setError("");
    await write("take it down", null);
    setBusy("");
  };
  const cancel = () => {
    if (text?.trim() && text.trim() !== posted?.text && !window.confirm("Throw away this draft?")) return;
    setText(null);
    setError("");
  };

  const working = !!busy;

  return (
    <section aria-label="This week's update" style={{ background: B.white, border: `1px solid ${B.border}`, borderLeft: `6px solid ${B.accent}`, padding: "12px 16px", display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <Newspaper size={16} aria-hidden="true" />
        <span style={{ ...label, color: B.text }}>This week · on their page</span>
        {posted && <span style={{ ...label, fontSize: 11 }}>Posted {timeAgo(posted.publishedAt) || "just now"}</span>}
        {due && text === null && (
          <span style={{ ...label, fontSize: 11, color: B.text, border: `1.5px dashed ${B.streetlight}`, padding: "0 6px", borderRadius: 2 }}>Update due</span>
        )}
      </div>

      {text === null ? (
        <>
          {posted
            ? <p style={{ margin: 0, fontSize: 15, lineHeight: 1.55, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{posted.text}</p>
            : <p style={{ margin: 0, fontSize: 14, color: B.textSub, lineHeight: 1.5 }}>Nothing on {client.name}'s page yet. Draft a few lines on what got done, what's next and what you need from them. You'll check it before it goes up.</p>}
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button type="button" style={{ ...btnInk, ...small }} disabled={working} onClick={draft}>
              <Sparkles size={14} aria-hidden="true" />{busy === "draft" ? "Writing…" : posted ? "Draft a new one" : "Draft this week's update"}
            </button>
            <button type="button" style={{ ...btnLine, ...small }} disabled={working} onClick={() => { setError(""); setText(posted?.text || ""); }}>
              <Pencil size={14} aria-hidden="true" />{posted ? "Edit" : "Write it myself"}
            </button>
            {posted && (
              <button type="button" style={{ ...btnLine, ...small }} disabled={working} onClick={remove}>
                <EyeOff size={14} aria-hidden="true" />{busy === "remove" ? "Taking down…" : "Take it down"}
              </button>
            )}
          </div>
        </>
      ) : (
        <form onSubmit={publish} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <span style={label}>{client.name} will read this</span>
            <textarea value={text} onChange={e => setText(e.target.value)} rows={5} maxLength={MAX_BLURB} disabled={working} autoFocus
              placeholder="This week I finished… Next up is… I still need…"
              style={{ ...input, resize: "vertical", lineHeight: 1.55, fontFamily: FONT.body }} />
          </label>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            <button type="submit" style={{ ...btnBrand, ...small }} disabled={working || !text.trim()}>
              <Send size={14} aria-hidden="true" />{busy === "publish" ? "Publishing…" : "Publish to their page"}
            </button>
            <button type="button" style={{ ...btnLine, ...small }} disabled={working} onClick={draft}>
              <Sparkles size={14} aria-hidden="true" />{busy === "draft" ? "Writing…" : "Redraft"}
            </button>
            <button type="button" style={{ ...btnLine, ...small }} disabled={working} onClick={cancel}>
              <X size={14} aria-hidden="true" />Cancel
            </button>
            <span style={{ ...label, fontSize: 11, marginLeft: "auto" }}>{text.length}/{MAX_BLURB}</span>
          </div>
        </form>
      )}

      {error && <div role="alert" style={{ fontSize: 14, color: B.redText }}>{error}</div>}
    </section>
  );
}
