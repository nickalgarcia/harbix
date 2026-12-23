// src/ClientLetters.jsx
// A client's Letters tab: the updates they sent through their private link,
// newest first. Letters that still need you (unread, or drafts waiting) show
// in full with the "Editor's reply" (AI-drafted panels to accept, edit or
// dismiss, or add as a note to an open panel). If the AI asked the client a
// follow-up question, the question and their answer show under the letter.
// Handled letters fold into one line each under Earlier mail, and
// archived ones into their own fold. Letters from every client are triaged
// in the header's New mail tray.

import { useEffect, useState } from "react";
import { Check, ChevronDown, ChevronUp, Paperclip, CornerDownRight } from "lucide-react";
import { doc, serverTimestamp, updateDoc } from "firebase/firestore";
import { db } from "./firebase";
import { B, FONT } from "./theme";
import { label, btnInk, btnLine } from "./ui";
import { timeAgo } from "./time";
import { isUnread } from "./data";
import EditorsReply from "./EditorsReply";
import Attachments from "./Attachments";
import SectionHead from "./SectionHead";

// A letter needs you while it's unread or has drafts waiting for an answer.
// Everything else is handled and folds into one line under Earlier mail.
const hasPending = (l) => l.ai?.status === "pending" || (l.ai?.drafts || []).some(d => d.state === "pending");
const needsYou   = (l) => l.status !== "archived" && (isUnread(l) || hasPending(l));

function summary(letter) {
  const drafts = letter.ai?.drafts || [];
  const added  = drafts.filter(d => d.state === "accepted").length;
  const noted  = drafts.filter(d => d.state === "noted").length;
  const parts  = [];
  if (added) parts.push(`${added} ${added === 1 ? "panel" : "panels"} added`);
  if (noted) parts.push(`${noted} ${noted === 1 ? "note" : "notes"} added`);
  return parts.join(" · ") || "No panels";
}

// The follow-up question the AI asked the client, and what they said.
function FollowUp({ followUp }) {
  if (!followUp?.question) return null;
  const answer = followUp.answer
    ? <p style={{ margin: 0, fontSize: 16, lineHeight: 1.5, whiteSpace: "pre-wrap" }}>“{followUp.answer}”</p>
    : <span style={{ fontSize: 14, color: B.textSub }}>{followUp.skipped ? "They skipped it." : "No answer yet."}</span>;
  return (
    <div style={{ display: "flex", gap: 8, borderLeft: `3px solid ${B.border}`, paddingLeft: 10 }}>
      <CornerDownRight size={15} color={B.textSub} aria-hidden="true" style={{ flexShrink: 0, marginTop: 2 }} />
      <div style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 0 }}>
        <span style={{ ...label, fontSize: 11 }}>Follow-up asked: <span style={{ textTransform: "none", letterSpacing: 0, fontFamily: "inherit" }}>{followUp.question}</span></span>
        {answer}
      </div>
    </div>
  );
}

async function setStatus(id, status) {
  try {
    await updateDoc(doc(db, "submissions", id), { status, updatedAt: serverTimestamp() });
  } catch (e) {
    console.error("Update letter failed:", e);
    window.alert("Couldn't update the letter. Try again.");
  }
}

function Letter({ letter, ink, projects, panels, focused, onOpenPanel, onFold }) {
  const isNew = isUnread(letter);
  return (
    <article id={`letter-${letter.id}`} tabIndex={-1}
      style={{ background: B.white, border: `1px solid ${focused ? B.text : B.border}`, borderLeft: `6px solid ${ink.hex}`, padding: "16px 20px",
        display: "flex", flexDirection: "column", gap: 10, boxShadow: focused ? `4px 4px 0 ${B.text}` : "none", scrollMarginTop: 200, outline: "none" }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
        <span style={label}>{letter.projectName || "General update"}{letter.pageName ? ` · Page: ${letter.pageName}` : ""}</span>
        <span style={{ ...label, color: isNew ? B.accent : B.textSub }}>{isNew ? "New · " : ""}{timeAgo(letter.createdAt)}</span>
      </div>
      <p style={{ margin: 0, fontSize: 17, lineHeight: 1.55, whiteSpace: "pre-wrap" }}>
        “{letter.message}”{letter.fromName ? <span style={{ color: B.textSub }}> — {letter.fromName}</span> : null}
      </p>
      <FollowUp followUp={letter.followUp} />
      <Attachments files={letter.attachments} />
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {letter.status !== "read" && letter.status !== "archived" && (
          <button type="button" style={btnInk} onClick={() => setStatus(letter.id, "read")}>Mark read</button>
        )}
        {letter.status !== "archived"
          ? <button type="button" style={btnLine} onClick={() => setStatus(letter.id, "archived")}>Archive</button>
          : <button type="button" style={btnLine} onClick={() => setStatus(letter.id, "read")}>Unarchive</button>}
        {onFold && <button type="button" style={{ ...btnLine, border: 0 }} onClick={onFold}><ChevronUp size={15} />Fold</button>}
      </div>
      <EditorsReply letter={letter} projects={projects} panels={panels} onOpenPanel={onOpenPanel} />
    </article>
  );
}

// One handled letter, folded to a line: date, snippet and what came of it.
function FoldedLetter({ letter, ink, onOpen }) {
  return (
    <li>
      <button type="button" onClick={onOpen} aria-expanded="false" id={`letter-${letter.id}`}
        style={{ width: "100%", minHeight: 48, display: "flex", alignItems: "center", gap: 12, padding: "8px 12px", cursor: "pointer", textAlign: "left", color: B.text, fontFamily: FONT.body,
          background: B.white, border: `1px solid ${B.border}`, borderLeft: `6px solid ${ink.hex}`, flexWrap: "wrap" }}>
        <span style={{ ...label, minWidth: 64 }}>{timeAgo(letter.createdAt)}</span>
        <span style={{ flex: "1 1 220px", minWidth: 0, fontSize: 14, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
          “{letter.message}”{letter.fromName ? <span style={{ color: B.textSub }}> — {letter.fromName}</span> : null}
        </span>
        {letter.attachments?.length > 0 && (
          <span style={{ ...label, display: "inline-flex", alignItems: "center", gap: 3 }} aria-label={`${letter.attachments.length} attached`}>
            <Paperclip size={13} aria-hidden="true" />{letter.attachments.length}
          </span>
        )}
        <span style={{ ...label, display: "inline-flex", alignItems: "center", gap: 4, color: summary(letter) === "No panels" ? B.textSub : B.accent }}>
          {summary(letter) !== "No panels" && <Check size={13} aria-hidden="true" />}{summary(letter)}
        </span>
        <ChevronDown size={16} aria-hidden="true" color={B.textSub} />
      </button>
    </li>
  );
}

// letters: this client's letters, newest first (already loaded).
// error: true if the letters listener failed.
// focusId/focusN: a letter opened from the New mail tray or a panel; it is
// unfolded, scrolled to and outlined. focusN changes on every click, so
// opening the same letter twice still finds it.
// onOpenPanel(id): open a panel made from one of these letters.
// The parent remounts this (via key) per client.
export default function ClientLetters({ client, ink, letters, error, projects, panels, focusId, focusN, onOpenPanel }) {
  // A letter that needed you stays in the list until you leave the tab, so
  // Mark read or accepting the last draft doesn't fold it away mid-read.
  const [stay, setStay] = useState(() => new Set(letters.filter(needsYou).map(l => l.id)));
  const arrived = letters.filter(l => needsYou(l) && !stay.has(l.id));
  if (arrived.length) setStay(s => new Set([...s, ...arrived.map(l => l.id)]));
  const inAttention = (l) => l.status !== "archived" && (needsYou(l) || stay.has(l.id));

  const attention = letters.filter(inAttention);
  const earlier   = letters.filter(l => l.status !== "archived" && !inAttention(l));
  const archived  = letters.filter(l => l.status === "archived");
  const newCount  = letters.filter(isUnread).length;

  // Unfolded letters, by id. A focused letter is always unfolded, and its
  // archive fold opened.
  const [openIds, setOpenIds]         = useState(() => new Set(focusId ? [focusId] : []));
  const [showArchived, setShowArchived] = useState(() => archived.some(l => l.id === focusId));
  const [seenN, setSeenN] = useState(focusN);
  if (focusN !== seenN) {
    setSeenN(focusN);
    if (focusId) {
      setOpenIds(s => new Set(s).add(focusId));
      if (archived.some(l => l.id === focusId)) setShowArchived(true);
    }
  }
  const unfold = (id) => setOpenIds(s => new Set(s).add(id));
  const fold   = (id) => setOpenIds(s => { const n = new Set(s); n.delete(id); return n; });

  // A push alert can land a moment before the letter itself does, so look
  // again once it's here.
  const focusHere = letters.some(l => l.id === focusId);
  useEffect(() => {
    if (!focusId || !focusHere) return;
    // Wait a frame so an unfolded letter is on the page before scrolling.
    const raf = requestAnimationFrame(() => {
      const el = document.getElementById(`letter-${focusId}`);
      if (el) { el.scrollIntoView({ behavior: "smooth", block: "start" }); el.focus({ preventScroll: true }); }
    });
    return () => cancelAnimationFrame(raf);
  }, [focusId, focusN, focusHere]);

  const renderFoldable = (l) => openIds.has(l.id)
    ? <li key={l.id}><Letter letter={l} ink={ink} projects={projects} panels={panels} focused={l.id === focusId} onOpenPanel={onOpenPanel} onFold={() => fold(l.id)} /></li>
    : <FoldedLetter key={l.id} letter={l} ink={ink} onOpen={() => unfold(l.id)} />;

  const list = { listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 8 };

  return (
    <section aria-label="Letters page" style={{ display: "flex", flexDirection: "column", gap: 14, fontFamily: FONT.body }}>
      <SectionHead title="Letters page" plain="Client updates">
        {newCount > 0 && <span style={{ ...label, fontSize: 14, color: B.accent }}>{newCount} new</span>}
      </SectionHead>

      {error && (
        <div role="alert" style={{ border: `2px solid ${B.red}`, padding: 18, color: B.redText, fontSize: 14 }}>
          Couldn't load letters. Refresh the page to try again.
        </div>
      )}

      {!error && letters.length === 0 && (
        <div style={{ border: `2px dashed ${B.border}`, padding: 22, textAlign: "center", color: B.textSub }}>
          No letters from {client.name} yet. Send them their private link (Share link, up top) and their updates will land here.
        </div>
      )}

      {!error && letters.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <span style={{ ...label, color: B.text, fontSize: 14 }}>Needs you · {attention.filter(needsYou).length}</span>
          {attention.length === 0
            ? <div style={{ fontSize: 14, color: B.textSub }}>All caught up with {client.name}.</div>
            : <ul style={{ ...list, gap: 12 }}>{attention.map(l => <li key={l.id}><Letter letter={l} ink={ink} projects={projects} panels={panels} focused={l.id === focusId} onOpenPanel={onOpenPanel} /></li>)}</ul>}
        </div>
      )}

      {earlier.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <span style={{ ...label, color: B.text, fontSize: 14 }}>Earlier mail · {earlier.length}</span>
          <ul style={list}>{earlier.map(renderFoldable)}</ul>
        </div>
      )}

      {archived.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <button type="button" onClick={() => setShowArchived(v => !v)} aria-expanded={showArchived}
            style={{ ...btnLine, alignSelf: "flex-start", minHeight: 36, fontSize: 12 }}>
            {showArchived ? <ChevronUp size={14} /> : <ChevronDown size={14} />}Archived · {archived.length}
          </button>
          {showArchived && <ul style={list}>{archived.map(renderFoldable)}</ul>}
        </div>
      )}
    </section>
  );
}
