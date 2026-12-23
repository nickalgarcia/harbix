// src/PushAlerts.jsx
// The foot of the New mail tray: push alerts for this device. On a phone or
// computer with alerts on, a client's update (or their answer to a follow-up
// question) pops up as a notification even when Phaseline is closed. Each
// device can hide the client's words, for a lock screen.

import { Bell, BellRing } from "lucide-react";
import { B } from "./theme";
import { label, btnBrand, btnLine } from "./ui";

const TEXT = {
  on:          "You'll get a notification when a client sends an update or answers a question. Signing out turns it off.",
  off:         "Get a notification when a client sends an update or answers a question, even with Phaseline closed.",
  blocked:     "Notifications are blocked for Phaseline. Allow them in this browser's site settings, then reload.",
  install:     "To get alerts on an iPhone or iPad, tap Share, then Add to Home Screen, and turn them on from there.",
  unsupported: "This browser can't show alerts. Try Chrome, Edge, Firefox or Safari.",
};

const small = { minHeight: 44, padding: "0 12px", fontSize: 12 };

// alerts: from usePushAlerts.
export default function PushAlerts({ alerts }) {
  const { status, busy, note, preview, turnOn, turnOff, test, setPreview } = alerts;
  if (!status) return null;
  const Icon = status === "on" ? BellRing : Bell;
  // aria-disabled, not disabled: a disabled button drops keyboard focus,
  // which would close the tray.
  const button = (text, onClick, style) => (
    <button type="button" aria-disabled={busy} onClick={() => { if (!busy) onClick(); }}
      style={{ ...style, ...small, opacity: busy ? 0.6 : 1 }}>{text}</button>
  );
  return (
    <div style={{ borderTop: `2px solid ${B.text}`, background: B.newsprint, padding: 14, display: "flex", flexDirection: "column", gap: 8 }}>
      <span style={{ ...label, color: B.text, display: "flex", alignItems: "center", gap: 6 }}>
        <Icon size={15} aria-hidden="true" />Alerts on this device{status === "on" ? " · On" : ""}
      </span>
      <span style={{ fontSize: 13, lineHeight: 1.45 }}>{TEXT[status]}</span>
      {status === "off" && <div>{button(busy ? "Turning on…" : "Turn on alerts", turnOn, btnBrand)}</div>}
      {status === "on" && (
        <label style={{ display: "flex", gap: 8, alignItems: "flex-start", fontSize: 13, lineHeight: 1.45, cursor: busy ? "default" : "pointer" }}>
          <input type="checkbox" checked={preview} aria-disabled={busy}
            onChange={e => { if (!busy) setPreview(e.target.checked); }}
            style={{ accentColor: B.accent, width: 18, height: 18, margin: "1px 0 0", flexShrink: 0 }} />
          <span><b>Show what the client wrote</b><br />
            <span style={{ color: B.textSub }}>Off: alerts here only say who it's from. Good for a phone's lock screen.</span></span>
        </label>
      )}
      {status === "on" && (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {button("Send a test", test, { ...btnLine, borderColor: B.text })}
          {button("Turn off", turnOff, { ...btnLine, border: 0 })}
        </div>
      )}
      <div role="status" style={{ fontSize: 13, lineHeight: 1.45, color: note?.bad ? B.redText : B.text }}>{note?.text}</div>
    </div>
  );
}
