// src/WrapUp.jsx
// An issue's wrap-up: the hours logged on its panels and the list of what
// shipped (done panels, with the day each was finished), as plain text to
// copy. No AI. Hours are optional per panel; the copy leaves them out
// unless "Include hours" is on.

import { useState } from "react";
import { X, PackageCheck } from "lucide-react";
import { B, FONT } from "./theme";
import { label } from "./ui";
import { formatHours } from "./catalog";
import CopyButton from "./CopyButton";

const millis = (t) => t?.toMillis?.() ?? 0;
const finishedAt = (p) => millis(p.doneAt) || millis(p.updatedAt) || millis(p.createdAt);

function shortDate(ms) {
  if (!ms) return "";
  const d = new Date(ms);
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric", ...(d.getFullYear() !== new Date().getFullYear() ? { year: "numeric" } : {}) });
}

const sum = (list) => Math.round(list.reduce((n, p) => n + (typeof p.hours === "number" ? p.hours : 0), 0) * 100) / 100;

// project: the issue. panels: its panels.
export default function WrapUp({ project, panels, ink, onClose }) {
  const [withHours, setWithHours] = useState(true);
  const shipped = panels.filter(p => p.status === "done").sort((a, b) => finishedAt(a) - finishedAt(b));
  const open    = panels.filter(p => p.status !== "done");
  const logged  = panels.filter(p => typeof p.hours === "number");
  const total   = sum(panels);
  const shippedHours = sum(shipped);
  const unlogged = shipped.filter(p => typeof p.hours !== "number").length;

  const lines = [
    `${project.name} (Issue #${project.issueNo}): wrap-up`,
    "",
    `Shipped (${shipped.length}):`,
    ...(shipped.length ? shipped.map(p => `- ${p.title}${finishedAt(p) ? ` (${shortDate(finishedAt(p))})` : ""}${withHours && typeof p.hours === "number" ? `, ${formatHours(p.hours)}` : ""}`) : ["- Nothing yet"]),
  ];
  if (withHours) {
    lines.push("", `Hours: ${formatHours(total)}${open.length && total !== shippedHours ? ` (${formatHours(shippedHours)} on shipped work)` : ""}`);
  }
  const text = lines.join("\n");

  return (
    <section aria-label={`${project.name} wrap-up`} style={{ background: B.white, border: `2px solid ${B.text}`, borderTop: `8px solid ${ink.hex}`, padding: "14px 18px", display: "flex", flexDirection: "column", gap: 14 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <PackageCheck size={18} aria-hidden="true" />
        <h3 style={{ margin: 0, flex: 1, fontFamily: FONT.display, fontWeight: 400, fontSize: 20 }}>Wrap-up · #{project.issueNo} {project.name}</h3>
        <button type="button" onClick={onClose} aria-label="Close wrap-up"
          style={{ minWidth: 40, minHeight: 40, border: `2px solid ${B.text}`, borderRadius: 3, background: B.white, cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center", color: B.text }}>
          <X size={16} />
        </button>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", border: `2px solid ${B.text}` }}>
        {[
          { n: shipped.length, label: "Shipped" },
          { n: formatHours(total), label: "Hours logged" },
          { n: open.length, label: "Still open" },
        ].map((s, i) => (
          <div key={s.label} style={{ padding: "10px 12px", borderLeft: i ? `2px solid ${B.text}` : 0, display: "flex", flexDirection: "column", gap: 2 }}>
            <span style={{ fontFamily: FONT.display, fontSize: 26, lineHeight: 1 }}>{s.n}</span>
            <span style={{ ...label, fontSize: 12 }}>{s.label}</span>
          </div>
        ))}
      </div>
      <span style={{ fontSize: 13, color: B.textSub, lineHeight: 1.45 }}>
        {logged.length ? `Hours from ${logged.length} of ${panels.length} ${panels.length === 1 ? "panel" : "panels"}.` : "No hours logged yet. Add them in each panel's Hours field."}
        {unlogged > 0 && logged.length > 0 ? ` ${unlogged} shipped ${unlogged === 1 ? "panel has" : "panels have"} no hours.` : ""}
      </span>

      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <span style={{ ...label, color: B.text }}>Shipped</span>
        {shipped.length === 0
          ? <span style={{ fontSize: 14, color: B.textSub }}>Nothing marked done on this issue yet.</span>
          : (
            <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
              {shipped.map(p => (
                <li key={p.id} style={{ display: "flex", gap: 12, alignItems: "baseline", padding: "8px 0", borderTop: `1px solid ${B.border}`, flexWrap: "wrap" }}>
                  <span style={{ flex: "1 1 220px", fontSize: 15, fontWeight: 600, lineHeight: 1.35, overflowWrap: "anywhere" }}>{p.title}</span>
                  {typeof p.hours === "number" && <span style={{ ...label, fontSize: 11, color: B.text }}>{formatHours(p.hours)}</span>}
                  <span style={{ fontSize: 13, color: B.textSub, whiteSpace: "nowrap" }}>{shortDate(finishedAt(p))}</span>
                </li>
              ))}
            </ul>
          )}
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 8, background: B.newsprint, border: `1px solid ${B.border}`, padding: 12 }}>
        <span style={{ ...label, color: B.text }}>To copy</span>
        <pre style={{ margin: 0, fontFamily: FONT.body, fontSize: 14, lineHeight: 1.5, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{text}</pre>
        <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
          <CopyButton text={text} label="Copy wrap-up" style={{ minHeight: 36, padding: "0 12px", fontSize: 12 }} />
          <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 14, cursor: "pointer" }}>
            <input type="checkbox" checked={withHours} onChange={e => setWithHours(e.target.checked)} style={{ accentColor: B.accent, width: 16, height: 16 }} />
            Include hours
          </label>
        </div>
      </div>
    </section>
  );
}
