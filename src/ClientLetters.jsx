// src/ClientLetters.jsx
// A client's Letters page: the updates they sent through their private link,
// shown inside their long box, newest first. Under each letter, the
// "Editor's reply" shows AI-drafted panels to accept, edit or dismiss.
// Letters from every client are triaged in the header's New mail tray.

import { useEffect, useState } from "react";
import { doc, serverTimestamp, updateDoc } from "firebase/firestore";
import { db } from "./firebase";
import { B, FONT } from "./theme";
import { label, btnInk, btnLine } from "./ui";
import { timeAgo } from "./time";
import { isUnread } from "./data";
import EditorsReply from "./EditorsReply";
import SectionHead from "./SectionHead";

const VIEWS = [
  { key: "new",      label: "New" },
  { key: "read",     label: "Read" },
  { key: "archived", label: "Archived" },
  { key: "all",      label: "All" },
];

async function setStatus(id, status) {
  try {
    await updateDoc(doc(db, "submissions", id), { status, updatedAt: serverTimestamp() });
  } catch (e) {
    console.error("Update letter failed:", e);
    window.alert("Couldn't update the letter. Try again.");
  }
}

function Letter({ letter, ink, projects, focused }) {
  const isNew = isUnread(letter);
  return (
    <article id={`letter-${letter.id}`} tabIndex={-1}
      style={{ background: B.white, border: `1px solid ${focused ? B.text : B.border}`, borderLeft: `6px solid ${ink.hex}`, padding: "16px 20px",
        display: "flex", flexDirection: "column", gap: 10, boxShadow: focused ? `4px 4px 0 ${B.text}` : "none", scrollMarginTop: 16, outline: "none" }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
        <span style={label}>{letter.projectName || "General update"}</span>
        <span style={{ ...label, color: isNew ? B.accent : B.textSub }}>{isNew ? "New · " : ""}{timeAgo(letter.createdAt)}</span>
      </div>
      <p style={{ margin: 0, fontSize: 17, lineHeight: 1.55, whiteSpace: "pre-wrap" }}>
        “{letter.message}”{letter.fromName ? <span style={{ color: B.textSub }}> — {letter.fromName}</span> : null}
      </p>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {letter.status !== "read" && letter.status !== "archived" && (
          <button type="button" style={btnInk} onClick={() => setStatus(letter.id, "read")}>Mark read</button>
        )}
        {letter.status !== "archived"
          ? <button type="button" style={btnLine} onClick={() => setStatus(letter.id, "archived")}>Archive</button>
          : <button type="button" style={btnLine} onClick={() => setStatus(letter.id, "read")}>Unarchive</button>}
      </div>
      <EditorsReply letter={letter} projects={projects} />
    </article>
  );
}

// letters: this client's letters, newest first (already loaded).
// error: true if the letters listener failed.
// focusId/focusN: a letter opened from the New mail tray; it is scrolled to
// and outlined. focusN changes on every tray click, so opening the same
// letter twice still finds it.
// The parent remounts this (via key) per client, so the starting filter is
// chosen fresh for each box.
export default function ClientLetters({ client, ink, letters, error, projects, focusId, focusN }) {
  const all      = letters;
  const newCount = all.filter(isUnread).length;

  // Start on New if there's new mail, else All. A letter opened from the
  // tray is always shown: New if it's still unread, else All.
  const startView = () => {
    const opened = focusId && all.find(l => l.id === focusId);
    if (opened) return isUnread(opened) ? "new" : "all";
    return newCount > 0 ? "new" : "all";
  };
  const [view, setView] = useState(startView);

  // Another tray click into this same box: reset the filter so the letter
  // shows, without remounting (which would throw away a draft being edited).
  const [seenN, setSeenN] = useState(focusN);
  if (focusN !== seenN) {
    setSeenN(focusN);
    setView(startView());
  }

  const shown = all.filter(l => view === "all" || l.status === view);

  useEffect(() => {
    if (!focusId) return;
    const el = document.getElementById(`letter-${focusId}`);
    if (el) { el.scrollIntoView({ behavior: "smooth", block: "start" }); el.focus({ preventScroll: true }); }
  }, [focusId, focusN]);

  return (
    <section aria-label="Letters page" style={{ display: "flex", flexDirection: "column", gap: 12, fontFamily: FONT.body }}>
      <SectionHead title="Letters page" plain="Client updates">
        {newCount > 0 && <span style={{ ...label, fontSize: 14, color: B.accent }}>{newCount} new</span>}
        {all.length > 0 && (
          <div role="group" aria-label="Show letters" style={{ display: "flex", border: `2px solid ${B.text}`, borderRadius: 3 }}>
            {VIEWS.map(v => (
              <button key={v.key} type="button" onClick={() => setView(v.key)} aria-pressed={view === v.key}
                style={{ minHeight: 36, padding: "0 10px", border: 0, cursor: "pointer", fontFamily: FONT.lettering, fontWeight: 700, fontSize: 13, letterSpacing: "0.06em", textTransform: "uppercase",
                  background: view === v.key ? B.text : "transparent", color: view === v.key ? B.white : B.text }}>{v.label}</button>
            ))}
          </div>
        )}
      </SectionHead>

      {error && (
        <div role="alert" style={{ border: `2px solid ${B.red}`, padding: 18, color: B.redText, fontSize: 14 }}>
          Couldn't load letters. Refresh the page to try again.
        </div>
      )}

      {!error && shown.length === 0 && (
        <div style={{ border: `2px dashed ${B.border}`, padding: 22, textAlign: "center", color: B.textSub, display: "flex", flexDirection: "column", gap: 12, alignItems: "center" }}>
          {all.length === 0
            ? <>No letters from {client.name} yet. Send them their private link above and their updates will land here.</>
            : view === "new"
              ? <>All caught up with {client.name}.
                  <button type="button" style={btnLine} onClick={() => setView("all")}>Show all letters</button></>
              : view === "read"
                ? `No read letters from ${client.name}.`
                : `Nothing archived for ${client.name}.`}
        </div>
      )}

      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {shown.map(l => <Letter key={l.id} letter={l} ink={ink} projects={projects} focused={l.id === focusId} />)}
      </div>
    </section>
  );
}
