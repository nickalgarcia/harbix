// src/ShareLink.jsx
// "Share link": the client's private link (/c/<token>) in a small popover,
// so it's one click away without sitting on the page every day.
// Making a new link lives in the client's Settings tab.

import { useEffect, useId, useRef, useState } from "react";
import { Link2, Copy, Check, ExternalLink } from "lucide-react";
import { B, FONT } from "./theme";
import { label, input, btnInk, btnLine } from "./ui";
import { clientLinkURL } from "./catalog";

export default function ShareLink({ client }) {
  const [open, setOpen]     = useState(false);
  const [copied, setCopied] = useState(false);
  const wrap = useRef(null);
  const btn  = useRef(null);
  const popId = useId();
  const url = clientLinkURL(client.linkToken);

  useEffect(() => {
    if (!open) return;
    const onKey  = (e) => { if (e.key === "Escape") { setOpen(false); btn.current?.focus(); } };
    const onDown = (e) => { if (!wrap.current?.contains(e.target)) setOpen(false); };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => { document.removeEventListener("keydown", onKey); document.removeEventListener("pointerdown", onDown); };
  }, [open]);
  const onBlur = (e) => { if (open && !e.currentTarget.contains(e.relatedTarget)) setOpen(false); };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch (e) {
      console.error("Copy failed:", e);
    }
  };

  return (
    <div ref={wrap} onBlur={onBlur} style={{ position: "relative" }}>
      <button ref={btn} type="button" onClick={() => setOpen(o => !o)} aria-expanded={open} aria-controls={popId}
        style={{ ...btnLine, minHeight: 40, background: B.white, borderColor: B.text }}>
        <Link2 size={15} aria-hidden="true" />Share link
      </button>
      {open && (
        <div id={popId} role="region" aria-label={`${client.name}'s private link`} tabIndex={-1}
          style={{ position: "absolute", right: 0, top: "calc(100% + 6px)", zIndex: 30, width: "min(400px, calc(100vw - 24px))", padding: 14,
            background: B.white, border: `3px solid ${B.text}`, boxShadow: "6px 6px 0 rgba(0,0,0,0.2)", display: "flex", flexDirection: "column", gap: 10, outline: "none", fontFamily: FONT.body }}>
          <span style={{ ...label, color: B.text }}>{client.name}'s private link</span>
          {client.active === false && (
            <span role="note" style={{ fontSize: 13, color: B.redText, lineHeight: 1.45, fontWeight: 700 }}>{client.name} is archived, so this link is off. Unarchive them in Settings to turn it back on.</span>
          )}
          <span style={{ fontSize: 13, color: B.textSub, lineHeight: 1.45 }}>Opens their report page and update form. Anyone with it can send updates, so share it only with {client.contactName || "them"}.</span>
          <input readOnly value={url} aria-label="Client link" onFocus={e => e.target.select()}
            style={{ ...input, fontFamily: FONT.lettering, fontSize: 14, letterSpacing: "0.02em", background: B.newsprint }} />
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button type="button" style={btnInk} onClick={copy}>{copied ? <Check size={15} /> : <Copy size={15} />}{copied ? "Copied" : "Copy link"}</button>
            <a href={url} target="_blank" rel="noopener noreferrer" style={{ ...btnLine, textDecoration: "none" }}><ExternalLink size={15} />Open page</a>
          </div>
        </div>
      )}
    </div>
  );
}
