// src/PanelList.jsx
// A client's panels (tasks), grouped by issue, with a status control.
// Panels come from accepted drafts on a client's Letters page. They stay hidden
// from the client's report page until a later step adds visibility.

import { useEffect, useState } from "react";
import { collection, doc, onSnapshot, query, serverTimestamp, updateDoc, where } from "firebase/firestore";
import { db } from "./firebase";
import { B, FONT } from "./theme";
import { label, input } from "./ui";
import SectionHead from "./SectionHead";
import { PANEL_TYPES, PANEL_STATUS, URGENCY, labelFor } from "./catalog";

function usePanels(clientId) {
  const [state, setState] = useState({ clientId: null, rows: null, error: false });
  useEffect(() => onSnapshot(
    query(collection(db, "panels"), where("clientId", "==", clientId)),
    snap => setState({ clientId, rows: snap.docs.map(d => ({ id: d.id, ...d.data() })), error: false }),
    err  => { console.error("panels listener error:", err); setState({ clientId, rows: null, error: true }); },
  ), [clientId]);
  return state.clientId === clientId ? state : { rows: null, error: false };
}

const ORDER = { todo: 0, doing: 1, blocked: 2, done: 3 };
const URG   = { urgent: 0, normal: 1, low: 2 };
const millis = (t) => t?.toMillis?.() ?? 0;
const sortPanels = (a, b) =>
  (ORDER[a.status] ?? 9) - (ORDER[b.status] ?? 9) ||
  (URG[a.urgency] ?? 9) - (URG[b.urgency] ?? 9) ||
  millis(a.createdAt) - millis(b.createdAt);

async function setStatus(panel, status) {
  try {
    await updateDoc(doc(db, "panels", panel.id), { status, updatedAt: serverTimestamp() });
  } catch (e) {
    console.error("Panel status failed:", e);
    window.alert("Couldn't change the panel. Try again.");
  }
}

function PanelRow({ panel }) {
  const done = panel.status === "done";
  return (
    <li style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 0", borderTop: `1px solid ${B.border}`, flexWrap: "wrap" }}>
      <div style={{ flex: "1 1 260px", minWidth: 0, display: "flex", flexDirection: "column", gap: 2, opacity: done ? 0.55 : 1 }}>
        <span style={{ fontWeight: 700, fontSize: 15, textDecoration: done ? "line-through" : "none" }}>
          {panel.urgency === "urgent" && !done && <span style={{ color: B.red, fontFamily: FONT.lettering, fontWeight: 700, fontSize: 12, letterSpacing: "0.06em", marginRight: 6 }}>URGENT</span>}
          {panel.title}
        </span>
        {panel.details && <span style={{ fontSize: 13, color: B.textSub, lineHeight: 1.4 }}>{panel.details}</span>}
      </div>
      <span style={{ ...label, fontSize: 11 }}>{labelFor(PANEL_TYPES, panel.type)}{panel.urgency === "low" ? ` · ${labelFor(URGENCY, "low")}` : ""}</span>
      <select aria-label={`Status of ${panel.title}`} value={panel.status} onChange={e => setStatus(panel, e.target.value)}
        style={{ ...input, width: "auto", minHeight: 36, padding: "4px 8px", fontSize: 13,
          borderColor: panel.status === "blocked" ? B.red : B.border, color: panel.status === "blocked" ? B.redText : B.text }}>
        {PANEL_STATUS.map(s => <option key={s.key} value={s.key}>{s.label}</option>)}
      </select>
    </li>
  );
}

export default function PanelList({ clientId, projects }) {
  const { rows: panels, error } = usePanels(clientId);
  if (error) return <div role="alert" style={{ fontSize: 14 }}>Couldn't load this client's panels. Refresh the page to try again.</div>;
  if (panels === null) return <div style={label}>Pulling panels…</div>;

  const groups = [
    ...projects.map(p => ({ key: p.id, title: `#${p.issueNo} ${p.name}`, rows: panels.filter(x => x.projectId === p.id) })),
    { key: "none", title: "No issue", rows: panels.filter(x => !projects.some(p => p.id === x.projectId)) },
  ].filter(g => g.rows.length > 0);

  const open = panels.filter(p => p.status !== "done").length;

  return (
    <section style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <SectionHead title="Panels" plain="Tasks">
        <span style={label}>{open} open</span>
      </SectionHead>
      {groups.length === 0 && (
        <div style={{ border: `2px dashed ${B.border}`, padding: 18, color: B.textSub, fontSize: 14 }}>
          No panels yet. When a letter comes in, accept a drafted panel in the Letters page above and it lands here.
        </div>
      )}
      {groups.map(g => (
        <div key={g.key}>
          <div style={{ ...label, color: B.text }}>{g.title}</div>
          <ul style={{ listStyle: "none", margin: "4px 0 0", padding: 0 }}>
            {g.rows.sort(sortPanels).map(p => <PanelRow key={p.id} panel={p} />)}
          </ul>
        </div>
      ))}
    </section>
  );
}
