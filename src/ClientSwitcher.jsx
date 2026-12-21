// src/ClientSwitcher.jsx
// "Switch box": a compact dropdown of every client, so the open client's page
// doesn't spend a screen on full-width cards. Shows each box's new-mail
// count; archived clients sit at the bottom.

import { useEffect, useId, useRef, useState } from "react";
import { ChevronDown, Plus, Check } from "lucide-react";
import { B, FONT } from "./theme";
import { label } from "./ui";
import { inkFor } from "./catalog";

// clients: all clients. currentId: the open one (may be null).
// unreadByClient: { clientId: count }. projectCount(id): issues per client.
export default function ClientSwitcher({ clients, currentId, unreadByClient, projectCount, onSelect, onNew }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef(null);
  const btn  = useRef(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    const onKey  = (e) => { if (e.key === "Escape") { setOpen(false); btn.current?.focus(); } };
    const onDown = (e) => { if (!wrap.current?.contains(e.target)) setOpen(false); };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => { document.removeEventListener("keydown", onKey); document.removeEventListener("pointerdown", onDown); };
  }, [open]);
  const onBlur = (e) => { if (open && !e.currentTarget.contains(e.relatedTarget)) setOpen(false); };

  const active   = clients.filter(c => c.active !== false);
  const archived = clients.filter(c => c.active === false);
  // New mail waiting in boxes other than this one.
  const elsewhere = clients.reduce((n, c) => n + (c.id !== currentId ? unreadByClient[c.id] || 0 : 0), 0);

  const pick = (id) => { setOpen(false); onSelect(id); };

  const row = (c) => {
    const ink = inkFor(c.color);
    const n = projectCount(c.id);
    const unread = unreadByClient[c.id] || 0;
    const isCur = c.id === currentId;
    return (
      <li key={c.id}>
        <button type="button" onClick={() => pick(c.id)} aria-current={isCur ? "true" : undefined}
          style={{ width: "100%", minHeight: 52, display: "flex", alignItems: "center", gap: 10, padding: "8px 12px", border: 0, borderTop: `1px solid ${B.border}`,
            background: isCur ? ink.light : B.white, cursor: "pointer", textAlign: "left", color: B.text, fontFamily: FONT.body }}>
          <span aria-hidden="true" style={{ width: 14, height: 28, background: ink.hex, border: `1.5px solid ${B.text}`, flexShrink: 0 }} />
          <span style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 1, opacity: c.active === false ? 0.6 : 1 }}>
            <span style={{ fontWeight: 800, fontSize: 15, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{c.name}</span>
            <span style={{ ...label, fontSize: 11 }}>{n} {n === 1 ? "issue" : "issues"}{c.contactName ? ` · ${c.contactName}` : ""}</span>
          </span>
          {unread > 0 && (
            <span style={{ background: B.accent, color: B.white, padding: "2px 7px", borderRadius: 2, fontFamily: FONT.lettering, fontWeight: 700, fontSize: 12, letterSpacing: "0.06em", textTransform: "uppercase" }}>{unread} new</span>
          )}
          {isCur && <Check size={16} aria-label="Open now" />}
        </button>
      </li>
    );
  };

  return (
    <div ref={wrap} onBlur={onBlur} style={{ position: "relative" }}>
      <button ref={btn} type="button" onClick={() => setOpen(o => !o)} aria-expanded={open} aria-controls={menuId}
        aria-label={`Switch box${elsewhere ? `, ${elsewhere} new ${elsewhere === 1 ? "letter" : "letters"} in other boxes` : ""}`}
        style={{ minHeight: 40, padding: "0 10px 0 12px", border: `2px solid ${B.text}`, borderRadius: 3, background: B.white, color: B.text, cursor: "pointer",
          display: "inline-flex", alignItems: "center", gap: 8, fontFamily: FONT.lettering, fontWeight: 700, fontSize: 14, letterSpacing: "0.06em", textTransform: "uppercase" }}>
        Switch box
        {elsewhere > 0 && (
          <span aria-hidden="true" style={{ minWidth: 20, height: 20, padding: "0 5px", borderRadius: 10, background: B.accent, color: B.white, fontFamily: FONT.body, fontSize: 11, fontWeight: 800, letterSpacing: 0, display: "inline-flex", alignItems: "center", justifyContent: "center" }}>{elsewhere}</span>
        )}
        <ChevronDown size={16} aria-hidden="true" style={{ transform: open ? "rotate(180deg)" : "none", transition: "transform 0.15s ease" }} />
      </button>

      {open && (
        <div id={menuId} role="region" aria-label="Clients" tabIndex={-1}
          style={{ position: "absolute", right: 0, top: "calc(100% + 6px)", zIndex: 30, width: "min(340px, calc(100vw - 24px))", maxHeight: "65vh", overflowY: "auto",
            background: B.white, border: `3px solid ${B.text}`, boxShadow: "6px 6px 0 rgba(0,0,0,0.2)", outline: "none" }}>
          <div style={{ ...label, color: B.text, padding: "10px 12px" }}>Long boxes · Clients</div>
          <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
            {active.map(row)}
          </ul>
          {archived.length > 0 && (
            <>
              <div style={{ ...label, padding: "12px 12px 6px", borderTop: `2px solid ${B.text}` }}>Archived</div>
              <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>{archived.map(row)}</ul>
            </>
          )}
          <button type="button" onClick={() => { setOpen(false); onNew(); }}
            style={{ width: "100%", minHeight: 48, display: "flex", alignItems: "center", gap: 8, padding: "0 12px", border: 0, borderTop: `2px solid ${B.text}`, background: B.newsprint,
              cursor: "pointer", color: B.text, fontFamily: FONT.body, fontWeight: 700, fontSize: 14 }}>
            <Plus size={16} />New client
          </button>
        </div>
      )}
    </div>
  );
}
