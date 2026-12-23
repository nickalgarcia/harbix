// src/MailTray.jsx
// "New mail": a small tray in the header that lists unread letters from every
// client. It's for triage only. Each letter opens its client's long box,
// where it can be read, answered and turned into panels. The foot of the tray
// turns push alerts on or off for this device.

import { useEffect, useId, useRef, useState } from "react";
import { Mail } from "lucide-react";
import { B, FONT } from "./theme";
import { label } from "./ui";
import { inkFor } from "./catalog";
import { timeAgo } from "./time";
import PushAlerts from "./PushAlerts";

// letters: unread letters from existing clients, newest first (null while loading).
// error: true if the letters listener failed.
// alerts: push alerts on this device, from usePushAlerts.
export default function MailTray({ letters, clients, error, onOpen, alerts }) {
  const [open, setOpen] = useState(false);
  const wrap    = useRef(null);
  const btn     = useRef(null);
  const panelId = useId();

  const unread = letters || [];
  const byId   = Object.fromEntries((clients || []).map(c => [c.id, c]));
  const count  = unread.length;

  // Close on Escape or a tap/click outside. pointerdown, not mousedown:
  // iOS Safari skips mouse events when the tap lands on plain content.
  useEffect(() => {
    if (!open) return;
    const onKey  = (e) => { if (e.key === "Escape") { setOpen(false); btn.current?.focus(); } };
    const onDown = (e) => { if (!wrap.current?.contains(e.target)) setOpen(false); };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => { document.removeEventListener("keydown", onKey); document.removeEventListener("pointerdown", onDown); };
  }, [open]);

  // Close when keyboard focus leaves the tray (Tab past the end). Not when the
  // whole window loses focus, which the browser's permission prompt can cause.
  const onBlur = (e) => { if (open && document.hasFocus() && !e.currentTarget.contains(e.relatedTarget)) setOpen(false); };

  return (
    <div ref={wrap} onBlur={onBlur} className="pl-tray-wrap">
      <button ref={btn} type="button" onClick={() => setOpen(o => !o)} aria-expanded={open} aria-controls={panelId}
        aria-label={count ? `New mail, ${count} unread` : "New mail, none unread"}
        style={{ minHeight: 44, padding: "0 12px", border: 0, background: open ? "rgba(255,255,255,0.1)" : "none", cursor: "pointer", display: "flex", alignItems: "center", gap: 8,
          color: count ? B.white : "rgba(255,255,255,0.65)", fontFamily: FONT.lettering, fontWeight: 700, fontSize: 15, letterSpacing: "0.08em", textTransform: "uppercase" }}>
        <Mail size={17} aria-hidden="true" />
        New mail
        {count > 0 && (
          <span aria-hidden="true" style={{ minWidth: 22, height: 22, padding: "0 6px", borderRadius: 11, background: B.newsprint, color: B.text, fontFamily: FONT.body, fontSize: 12, fontWeight: 800, letterSpacing: 0, display: "inline-flex", alignItems: "center", justifyContent: "center" }}>{count}</span>
        )}
      </button>

      {open && (
        // tabIndex -1: a click on the tray's own text keeps focus inside it,
        // so onBlur above doesn't close it.
        <section id={panelId} aria-label="New mail" tabIndex={-1} className="pl-tray"
          style={{ position: "absolute", top: "calc(100% + 6px)", zIndex: 40, width: "min(380px, calc(100vw - 24px))", maxHeight: "70vh", overflowY: "auto",
            background: B.white, color: B.text, border: `3px solid ${B.text}`, boxShadow: `6px 6px 0 rgba(0,0,0,0.25)`, fontFamily: FONT.body, outline: "none" }}>
          <div style={{ padding: "12px 14px", borderBottom: `2px solid ${B.text}`, display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
            <span style={{ fontFamily: FONT.display, fontSize: 18 }}>New mail</span>
            <span style={label}>Unread client updates</span>
          </div>

          {letters === null && <div style={{ ...label, padding: 14 }}>Opening the mailbag…</div>}
          {error && (
            <div role="alert" style={{ padding: "18px 14px", color: B.redText, fontSize: 14, lineHeight: 1.5 }}>
              Couldn't load letters. Refresh the page to try again.
            </div>
          )}
          {letters !== null && !error && count === 0 && (
            <div style={{ padding: "18px 14px", color: B.textSub, fontSize: 14, lineHeight: 1.5 }}>
              All caught up. When a client sends an update from their private link, it shows up here.
            </div>
          )}

          <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
            {unread.map(l => {
              const client = byId[l.clientId];
              const ink = inkFor(client?.color);
              return (
                <li key={l.id} style={{ borderTop: `1px solid ${B.border}` }}>
                  <button type="button" onClick={() => { setOpen(false); onOpen(l.clientId, l.id); }}
                    style={{ width: "100%", textAlign: "left", background: "none", border: 0, borderLeft: `6px solid ${ink.hex}`, padding: "10px 14px", cursor: "pointer", display: "flex", flexDirection: "column", gap: 4, color: B.text }}>
                    <span style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                      <span style={{ ...label, color: B.text }}>{client?.name || l.clientName}{l.projectName ? ` · ${l.projectName}` : ""}</span>
                      <span style={label}>{timeAgo(l.createdAt)}</span>
                    </span>
                    <span style={{ fontSize: 14, lineHeight: 1.4, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{l.message}</span>
                    <span style={{ ...label, fontSize: 11, color: B.accent }}>Open their long box →</span>
                  </button>
                </li>
              );
            })}
          </ul>

          <PushAlerts alerts={alerts} />
        </section>
      )}
    </div>
  );
}
