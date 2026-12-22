// src/Summary.jsx
// A saved AI summary with a Refresh button: the pull list's summary line
// and each client's "Previously on…" recap. The text lives in
// summaries/{id} (written by /api/assist). The first time a page has none,
// it asks for one once; after that it only changes when Refresh is clicked.
// "Out of date" shows when what it was written from has changed since.

import { useEffect, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";
import { B } from "./theme";
import { label, btnLine } from "./ui";
import { timeAgo } from "./time";
import { assist, useSummary } from "./data";

const ERRORS = {
  ai_off:       "AI is off. Add ANTHROPIC_API_KEY to turn it on.",
  rate_limited: "That's a lot of refreshing. Try again in a minute.",
};

// summaryId: "pull-list" or "client-<id>". action/clientId: what to ask
// /api/assist for. heading: the strip's label. icon: a lucide icon.
// changedSince(ms): true if anything it covers changed after that time.
export default function Summary({ summaryId, action, clientId = null, heading, icon: Icon, changedSince, emptyText }) {
  const { data } = useSummary(summaryId);
  const [busy, setBusy]   = useState(false);
  const [error, setError] = useState("");
  const tried = useRef(null);

  // None yet: write one, once per summary per visit.
  useEffect(() => {
    if (data !== null || tried.current === summaryId) return;
    tried.current = summaryId;
    assist({ action, clientId, auto: true }).catch(e => setError(e.message));
  }, [data, summaryId, action, clientId]);

  const refresh = async () => {
    setBusy(true); setError("");
    try { await assist({ action, clientId }); }
    catch (e) { setError(e.message); }
    finally { setBusy(false); }
  };

  const at = data?.at?.toMillis?.();
  const stale = !!at && !busy && changedSince(at);
  const writing = busy || (data === null && !error);
  const message = error ? (ERRORS[error] || "Couldn't write it. Try Refresh.") : null;

  return (
    <section aria-label={heading} aria-busy={writing}
      style={{ background: B.newsprint, border: `1px solid ${B.border}`, borderLeft: `6px solid ${B.text}`, padding: "12px 16px", display: "flex", flexDirection: "column", gap: 6 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <span style={{ ...label, color: B.text, display: "inline-flex", alignItems: "center", gap: 6 }}>{Icon && <Icon size={13} aria-hidden="true" />}{heading}</span>
        {at && <span style={{ ...label, fontSize: 11 }}>· Updated {timeAgo(data.at)}</span>}
        {stale && <span style={{ ...label, fontSize: 11, color: B.text, background: B.white, border: `1.5px dashed ${B.streetlight}`, padding: "0 6px" }}>Out of date</span>}
        <span style={{ flex: 1 }} />
        <button type="button" onClick={refresh} disabled={writing}
          style={{ ...btnLine, minHeight: 34, padding: "0 10px", fontSize: 11, background: B.white, opacity: writing ? 0.6 : 1 }}>
          <RefreshCw size={12} aria-hidden="true" />{writing ? "Writing…" : "Refresh"}
        </button>
      </div>
      {data?.text
        ? <p style={{ margin: 0, fontSize: 16, lineHeight: 1.5, color: B.text, opacity: busy ? 0.6 : 1 }}>{data.text}</p>
        : !message && <p style={{ margin: 0, fontSize: 15, color: B.textSub }}>{writing ? "Writing it now…" : emptyText}</p>}
      {message && <div role="alert" style={{ fontSize: 14, color: B.redText }}>{message}</div>}
    </section>
  );
}
