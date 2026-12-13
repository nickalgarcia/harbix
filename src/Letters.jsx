// src/Letters.jsx
// The Letters page: client updates sent through their private link, newest
// first. Home of the dashboard. Under each letter, the "Editor's reply"
// shows AI-drafted panels to accept, edit or dismiss.

import { useEffect, useState } from "react";
import { collection, doc, onSnapshot, orderBy, query, serverTimestamp, updateDoc } from "firebase/firestore";
import { db } from "./firebase";
import { B, FONT } from "./theme";
import { label, h2, input, btnInk, btnLine } from "./ui";
import { inkFor } from "./catalog";
import { timeAgo } from "./time";
import EditorsReply from "./EditorsReply";

const VIEWS = [
  { key: "new",      label: "New" },
  { key: "read",     label: "Read" },
  { key: "archived", label: "Archived" },
  { key: "all",      label: "All" },
];

function useLive(q, deps) {
  const [rows, setRows] = useState(null);
  useEffect(() => onSnapshot(q(),
    snap => setRows(snap.docs.map(d => ({ id: d.id, ...d.data() }))),
    err  => { console.error("listener error:", err); setRows([]); }),
  deps); // eslint-disable-line react-hooks/exhaustive-deps
  return rows;
}

async function setStatus(id, status) {
  try {
    await updateDoc(doc(db, "submissions", id), { status, updatedAt: serverTimestamp() });
  } catch (e) {
    console.error("Update letter failed:", e);
    window.alert("Couldn't update the letter. Try again.");
  }
}

function Letter({ letter, client, projects }) {
  const ink = inkFor(client?.color);
  const isNew = letter.status === "new";
  return (
    <article style={{ background: B.white, border: `1px solid ${B.border}`, borderLeft: `6px solid ${ink.hex}`, padding: "16px 20px", display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
        <span style={label}>
          {letter.clientName || client?.name || "Unknown client"}
          {letter.projectName ? ` · ${letter.projectName}` : ""}
        </span>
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

export default function Letters({ onOpenLongBoxes }) {
  const letters = useLive(() => query(collection(db, "submissions"), orderBy("createdAt", "desc")), []);
  const clients = useLive(() => query(collection(db, "clients"), orderBy("createdAt", "asc")), []);
  const projects = useLive(() => query(collection(db, "projects"), orderBy("createdAt", "asc")), []);
  const [view, setView]         = useState("new");
  const [clientId, setClientId] = useState("all");

  const byId     = Object.fromEntries((clients || []).map(c => [c.id, c]));
  const all      = letters || [];
  const newCount = all.filter(l => l.status === "new").length;
  const shown    = all
    .filter(l => view === "all" || l.status === view)
    .filter(l => clientId === "all" || l.clientId === clientId);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18, fontFamily: FONT.body }}>
      <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 12, flexWrap: "wrap", borderBottom: `3px solid ${B.text}`, paddingBottom: 10 }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: 12, flexWrap: "wrap" }}>
          <h1 style={{ ...h2, fontSize: 34 }}>Letters page</h1>
          {newCount > 0 && <span style={{ ...label, fontSize: 15, color: B.accent }}>{newCount} new</span>}
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <div role="group" aria-label="Show" style={{ display: "flex", border: `2px solid ${B.text}`, borderRadius: 3 }}>
            {VIEWS.map(v => (
              <button key={v.key} type="button" onClick={() => setView(v.key)} aria-pressed={view === v.key}
                style={{ minHeight: 40, padding: "0 12px", border: 0, cursor: "pointer", fontFamily: FONT.lettering, fontWeight: 700, fontSize: 13, letterSpacing: "0.06em", textTransform: "uppercase",
                  background: view === v.key ? B.text : "transparent", color: view === v.key ? B.white : B.text }}>{v.label}</button>
            ))}
          </div>
          <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span style={label}>Client</span>
            <select value={clientId} onChange={e => setClientId(e.target.value)} style={{ ...input, width: "auto", minWidth: 180 }}>
              <option value="all">All clients</option>
              {(clients || []).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
        </div>
      </div>

      {letters === null && <div style={label}>Opening the mailbag…</div>}

      {letters !== null && shown.length === 0 && (
        <div style={{ border: `2px dashed ${B.border}`, padding: 28, textAlign: "center", color: B.textSub, display: "flex", flexDirection: "column", gap: 12, alignItems: "center" }}>
          {all.length === 0
            ? <>No letters yet. Send a client their private link and their updates will land here.
                <button type="button" style={btnInk} onClick={onOpenLongBoxes}>Open long boxes</button></>
            : view === "new" ? "All caught up. Nothing new in the mailbag." : "Nothing here."}
        </div>
      )}

      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {shown.map(l => (
          <Letter key={l.id} letter={l} client={byId[l.clientId]}
            projects={(projects || []).filter(p => p.clientId === l.clientId).sort((a, b) => (a.issueNo || 0) - (b.issueNo || 0))} />
        ))}
      </div>
    </div>
  );
}
