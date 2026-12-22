// src/PanelList.jsx
// A client's Panels tab: their tasks as a small board grouped by status
// (To do, In progress, Blocked, Done). Small issue covers along the top filter
// the board to one project. Clicking a panel opens its drawer, where it can be
// edited and notes logged. "New panel" adds one by hand (say, from a call).

import { useState } from "react";
import { addDoc, collection, serverTimestamp } from "firebase/firestore";
import { Plus, MessageSquare, Mail, Eye } from "lucide-react";
import { db } from "./firebase";
import { B, FONT } from "./theme";
import { label, input, btnInk, btnLine } from "./ui";
import SectionHead from "./SectionHead";
import { PANEL_TYPES, SIZES, PANEL_STATUS, URGENCY, labelFor, issueLabel, shownToClient, waitingAsk, formatHours } from "./catalog";

const URG = { urgent: 0, normal: 1, low: 2 };
const millis = (t) => t?.toMillis?.() ?? 0;
const byUrgency = (a, b) => (URG[a.urgency] ?? 9) - (URG[b.urgency] ?? 9) || millis(a.createdAt) - millis(b.createdAt);
const byRecent  = (a, b) => millis(b.updatedAt) - millis(a.updatedAt);
const DONE_SHOWN = 5;

// ── Issue filter: small covers ────────────────────────────────
function MiniCover({ title, no, ink, count, active, onClick, plain }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active}
      style={{ display: "flex", alignItems: "center", gap: 10, minHeight: 64, padding: "6px 12px 6px 6px", cursor: "pointer", textAlign: "left", color: B.text, fontFamily: FONT.body,
        background: active ? B.white : "transparent", border: `2px solid ${active ? B.text : B.border}`, boxShadow: active ? `3px 3px 0 ${B.text}` : "none" }}>
      {plain ? (
        <span aria-hidden="true" style={{ width: 34, height: 50, border: `2px dashed ${B.muted}`, flexShrink: 0 }} />
      ) : (
        <span aria-hidden="true" style={{ width: 34, height: 50, border: `2px solid ${B.text}`, background: ink.light, display: "flex", flexDirection: "column", flexShrink: 0 }}>
          <span style={{ height: 12, background: ink.hex, borderBottom: `2px solid ${B.text}`, fontFamily: FONT.display, fontSize: 8, lineHeight: "10px", color: ink.onHex, textAlign: "right", paddingRight: 2 }}>{no ? `#${no}` : ""}</span>
          <span className="pl-halftone" style={{ flex: 1, margin: 3, backgroundColor: ink.hex, opacity: 0.75 }} />
        </span>
      )}
      <span style={{ display: "flex", flexDirection: "column", gap: 1, minWidth: 0 }}>
        <span style={{ fontWeight: 800, fontSize: 14, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: 180 }}>{title}</span>
        <span style={{ ...label, fontSize: 11 }}>{count} open</span>
      </span>
    </button>
  );
}

// ── New panel form ────────────────────────────────────────────
function NewPanelForm({ clientId, projects, defaultIssue, onCreated, onCancel }) {
  const [title, setTitle]     = useState("");
  const [projectId, setProj]  = useState(defaultIssue && defaultIssue !== "none" ? defaultIssue : "");
  const [type, setType]       = useState("change");
  const [urgency, setUrgency] = useState("normal");
  const [saving, setSaving]   = useState(false);

  const save = async (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      const ref = await addDoc(collection(db, "panels"), {
        clientId,
        projectId:       projectId || null,
        title:           title.trim().slice(0, 120),
        details:         "",
        type,
        urgency,
        status:          "todo",
        statusAt:        serverTimestamp(),
        visibleToClient: false,
        sourceLetterId:  null,
        noteCount:       0,
        createdAt:       serverTimestamp(),
        updatedAt:       serverTimestamp(),
      });
      onCreated(ref.id);
    } catch (err) {
      console.error("Create panel failed:", err);
      window.alert("Couldn't add the panel. Try again.");
      setSaving(false);
    }
  };

  return (
    <form onSubmit={save} style={{ background: B.white, border: `2.5px solid ${B.text}`, padding: 16, display: "flex", flexDirection: "column", gap: 10 }}>
      <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <span style={label}>New panel</span>
        <input style={input} value={title} onChange={e => setTitle(e.target.value)} maxLength={120} placeholder="What needs doing?" autoFocus />
      </label>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <select aria-label="Issue" value={projectId} onChange={e => setProj(e.target.value)} style={{ ...input, width: "auto", minWidth: 160 }}>
          <option value="">No issue</option>
          {projects.map(p => <option key={p.id} value={p.id}>#{p.issueNo} {p.name}</option>)}
        </select>
        <select aria-label="Type" value={type} onChange={e => setType(e.target.value)} style={{ ...input, width: "auto" }}>
          {PANEL_TYPES.map(t => <option key={t.key} value={t.key}>{t.label}</option>)}
        </select>
        <select aria-label="Urgency" value={urgency} onChange={e => setUrgency(e.target.value)} style={{ ...input, width: "auto" }}>
          {URGENCY.map(t => <option key={t.key} value={t.key}>{t.label}</option>)}
        </select>
      </div>
      <span style={{ fontSize: 13, color: B.textSub }}>You can add details and notes once it's on the board.</span>
      <div style={{ display: "flex", gap: 8 }}>
        <button type="submit" style={btnInk} disabled={saving || !title.trim()}>{saving ? "Adding…" : "Add panel"}</button>
        <button type="button" style={btnLine} onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}

// ── One card on the board ─────────────────────────────────────
function PanelCard({ panel, projects, showIssue, ink, onOpen }) {
  const done = panel.status === "done";
  const urgent = panel.urgency === "urgent" && !done;
  const notes = panel.noteCount || 0;
  return (
    <li>
      <button type="button" onClick={() => onOpen(panel.id)}
        aria-label={`${panel.title}${urgent ? ", urgent" : ""}. Open panel`}
        className="pl-card"
        style={{ width: "100%", textAlign: "left", cursor: "pointer", background: B.white, color: B.text, fontFamily: FONT.body, padding: "10px 12px",
          border: `1px solid ${B.border}`, borderLeft: `5px solid ${urgent ? B.red : ink.hex}`, display: "flex", flexDirection: "column", gap: 6, opacity: done ? 0.6 : 1 }}>
        {urgent && <span style={{ ...label, fontSize: 11, color: B.red }}>Urgent</span>}
        <span style={{ fontWeight: 700, fontSize: 15, lineHeight: 1.3, textDecoration: done ? "line-through" : "none" }}>{panel.title}</span>
        {panel.details && !done && (
          <span style={{ fontSize: 13, color: B.textSub, lineHeight: 1.4, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{panel.details}</span>
        )}
        <span style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", ...label, fontSize: 11 }}>
          <span>{labelFor(PANEL_TYPES, panel.type)}{panel.urgency === "low" ? " · Low" : ""}</span>
          {panel.size && <span style={{ border: `1px solid ${B.text}`, color: B.text, padding: "0 5px", borderRadius: 2 }}>{labelFor(SIZES, panel.size)}</span>}
          {typeof panel.hours === "number" && <span>{formatHours(panel.hours)}</span>}
          {waitingAsk(panel) && <span style={{ background: B.streetlight, color: B.text, padding: "0 5px", borderRadius: 2 }}>Waiting on client</span>}
          {showIssue && <span>{issueLabel(projects, panel.projectId)}</span>}
          {notes > 0 && <span style={{ display: "inline-flex", alignItems: "center", gap: 3 }} aria-label={`${notes} ${notes === 1 ? "note" : "notes"}`}><MessageSquare size={12} aria-hidden="true" />{notes}</span>}
          {panel.sourceLetterId && <Mail size={12} aria-label="From a letter" />}
          {shownToClient(panel) && <span style={{ display: "inline-flex", alignItems: "center", gap: 3, color: B.accent }}><Eye size={12} aria-hidden="true" />Client sees</span>}
        </span>
      </button>
    </li>
  );
}

// client, ink: the open client. projects: their issues. panels: their panels
// (null while loading). issue: the issue filter (a project id, "none" or null
// for all). onIssue/onOpenPanel: change the filter / open a panel's drawer.
export default function PanelList({ client, ink, projects, panels, error, issue, onIssue, onOpenPanel }) {
  const [adding, setAdding]     = useState(false);
  const [allDone, setAllDone]   = useState(false);

  if (error) return <div role="alert" style={{ border: `2px solid ${B.red}`, padding: 18, color: B.redText, fontSize: 14 }}>Couldn't load {client.name}'s panels. Refresh the page to try again.</div>;
  if (panels === null) return <div style={label}>Pulling panels…</div>;

  const inIssue = (p, id) => id === "none" ? !projects.some(x => x.id === p.projectId) : p.projectId === id;
  const openIn  = (id) => panels.filter(p => p.status !== "done" && inIssue(p, id)).length;
  const hasLoose = panels.some(p => inIssue(p, "none"));
  // A filter for an issue that isn't this client's (old link) shows everything.
  const filter  = issue === "none" || projects.some(p => p.id === issue) ? issue : null;
  const shown   = filter ? panels.filter(p => inIssue(p, filter)) : panels;
  const open    = panels.filter(p => p.status !== "done").length;

  return (
    <section style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <SectionHead title="Panels" plain="Tasks">
        <span style={label}>{open} open</span>
        {!adding && <button type="button" style={btnInk} onClick={() => setAdding(true)}><Plus size={15} />New panel</button>}
      </SectionHead>

      {(projects.length > 0 || hasLoose) && (
        <div role="group" aria-label="Filter by issue" style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <MiniCover plain title="All issues" count={open} active={!filter} onClick={() => onIssue(null)} />
          {projects.map(p => (
            <MiniCover key={p.id} title={p.name} no={p.issueNo} ink={ink} count={openIn(p.id)} active={filter === p.id} onClick={() => onIssue(p.id)} />
          ))}
          {hasLoose && <MiniCover plain title="No issue" count={openIn("none")} active={filter === "none"} onClick={() => onIssue("none")} />}
        </div>
      )}

      {adding && (
        <NewPanelForm clientId={client.id} projects={projects} defaultIssue={filter}
          onCreated={(id) => { setAdding(false); onOpenPanel(id); }} onCancel={() => setAdding(false)} />
      )}

      {panels.length === 0 && !adding && (
        <div style={{ border: `2px dashed ${B.border}`, padding: 22, color: B.textSub, fontSize: 14, textAlign: "center" }}>
          No panels for {client.name} yet. Accept a drafted panel on a letter, or add one with New panel.
        </div>
      )}

      {panels.length > 0 && (
        <div className="pl-board">
          {PANEL_STATUS.map(s => {
            let rows = shown.filter(p => p.status === s.key);
            const total = rows.length;
            if (s.key === "done") {
              rows = rows.sort(byRecent);
              if (!allDone) rows = rows.slice(0, DONE_SHOWN);
            } else {
              rows = rows.sort(byUrgency);
            }
            return (
              <section key={s.key} aria-label={s.label} style={{ display: "flex", flexDirection: "column", gap: 8, minWidth: 0 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", borderBottom: `3px solid ${s.key === "blocked" && total ? B.red : B.text}`, paddingBottom: 6 }}>
                  <span style={{ ...label, color: s.key === "blocked" && total ? B.redText : B.text, fontSize: 14 }}>{s.label}</span>
                  <span style={label}>{total}</span>
                </div>
                {total === 0 && <div style={{ fontSize: 13, color: B.muted, padding: "6px 2px" }}>{s.key === "blocked" ? "Nothing stuck." : "Empty."}</div>}
                <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 8 }}>
                  {rows.map(p => <PanelCard key={p.id} panel={p} projects={projects} showIssue={!filter} ink={ink} onOpen={onOpenPanel} />)}
                </ul>
                {s.key === "done" && total > DONE_SHOWN && (
                  <button type="button" style={{ ...btnLine, minHeight: 36, fontSize: 12 }} onClick={() => setAllDone(v => !v)}>
                    {allDone ? "Show fewer" : `Show all ${total} done`}
                  </button>
                )}
              </section>
            );
          })}
        </div>
      )}
    </section>
  );
}
