// src/ClientPage.jsx
// What a client sees at their private link (/c/<token>): a form to send an
// update, and a status list of what they've asked for: each request's title
// and where it stands (Up next, In progress, On hold, Done), grouped by
// project. No notes, descriptions or internal details ever reach this page;
// /api/client only sends safe fields. No login, no email.

import { useEffect, useState } from "react";
import { B, FONT } from "./theme";
import { label, input, btnBrand, btnLine } from "./ui";
import { Check, Clock, PauseCircle, Inbox, ChevronDown, ChevronUp } from "lucide-react";
import { STAGES, stageIndex, CLIENT_STATUS } from "./catalog";

const ERRORS = {
  rate_limited:     "That's a lot of updates in a minute. Wait a moment and try again.",
  message_required: "Write a few words about what you need first.",
  message_too_long: "That message is too long. Try splitting it into two updates.",
  not_found:        "This link isn't active anymore. Please contact Nick for a new one.",
};

function StageBar({ stage }) {
  const current = stageIndex(stage);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <div style={{ display: "grid", gridTemplateColumns: `repeat(${STAGES.length}, minmax(0, 1fr))`, gap: 4 }} aria-hidden="true">
        {STAGES.map((s, k) => <div key={s.key} style={{ height: 8, borderRadius: 2, background: k <= current ? B.accent : B.border }} />)}
      </div>
      <span style={{ fontSize: 14, color: B.textSub }}>
        Step {current + 1} of {STAGES.length}: <strong style={{ color: B.text }}>{STAGES[current].hint}</strong>
      </span>
    </div>
  );
}

function UpdateForm({ token, projects, onSent }) {
  const [projectId, setProjectId] = useState(projects.length === 1 ? projects[0].id : "");
  const [fromName, setFromName]   = useState("");
  const [message, setMessage]     = useState("");
  const [website, setWebsite]     = useState(""); // honeypot
  const [sending, setSending]     = useState(false);
  const [error, setError]         = useState("");

  const send = async (e) => {
    e.preventDefault();
    if (!message.trim()) { setError(ERRORS.message_required); return; }
    setSending(true); setError("");
    try {
      const r = await fetch("/api/submit", {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({ token, projectId: projectId || null, fromName, message, website }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok || !data.ok) throw new Error(data.error || "save_failed");
      onSent({ message: message.trim(), project: projects.find(p => p.id === projectId) || null });
    } catch (err) {
      setError(ERRORS[err.message] || "Something went wrong and your update wasn't sent. Please try again.");
      setSending(false);
    }
  };

  return (
    <form onSubmit={send} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {projects.length > 1 && (
        <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <span style={label}>Which project?</span>
          <select style={input} value={projectId} onChange={e => setProjectId(e.target.value)}>
            <option value="">Not sure / general</option>
            {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
      )}
      <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <span style={label}>What do you need?</span>
        <textarea value={message} onChange={e => setMessage(e.target.value)} rows={6} maxLength={4000}
          placeholder="Describe the change in your own words. For example: can we swap the photo at the top of the homepage?"
          style={{ ...input, resize: "vertical", lineHeight: 1.5 }} />
      </label>
      <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <span style={label}>Your name (optional)</span>
        <input style={input} value={fromName} onChange={e => setFromName(e.target.value)} maxLength={100} autoComplete="name" />
      </label>
      {/* Honeypot: hidden from people, tempting to bots */}
      <div aria-hidden="true" style={{ position: "absolute", left: "-10000px", width: 1, height: 1, overflow: "hidden" }}>
        <label>Website<input tabIndex={-1} autoComplete="off" value={website} onChange={e => setWebsite(e.target.value)} /></label>
      </div>
      {error && <div role="alert" style={{ background: B.redBg, color: B.redText, padding: "10px 14px", borderRadius: 4, fontSize: 15 }}>{error}</div>}
      <button type="submit" style={{ ...btnBrand, alignSelf: "flex-start", opacity: sending ? 0.7 : 1 }} disabled={sending}>
        {sending ? "Sending…" : "Send update"}
      </button>
    </form>
  );
}

// ── Status list ───────────────────────────────────────────────
const ORDER = { doing: 0, blocked: 1, todo: 2, done: 3 };
const DONE_SHOWN = 3;

function shortDate(isoString) {
  if (!isoString) return "";
  const d = new Date(isoString);
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric", ...(d.getFullYear() !== new Date().getFullYear() ? { year: "numeric" } : {}) });
}

function StatusPill({ status }) {
  const text = CLIENT_STATUS[status] || CLIENT_STATUS.todo;
  const base = { display: "inline-flex", alignItems: "center", gap: 5, padding: "3px 9px", borderRadius: 2, whiteSpace: "nowrap",
    fontFamily: FONT.lettering, fontWeight: 700, fontSize: 13, letterSpacing: "0.06em", textTransform: "uppercase" };
  if (status === "doing")   return <span style={{ ...base, background: B.accent, color: B.white, border: `1.5px solid ${B.accent}` }}><Clock size={13} aria-hidden="true" />{text}</span>;
  if (status === "blocked") return <span style={{ ...base, background: "#FBF0DA", color: B.amberText, border: `1.5px solid ${B.streetlight}` }}><PauseCircle size={13} aria-hidden="true" />{text}</span>;
  if (status === "done")    return <span style={{ ...base, background: B.accentLight, color: B.accent, border: `1.5px solid ${B.accentLight}` }}><Check size={13} aria-hidden="true" />{text}</span>;
  return <span style={{ ...base, background: B.white, color: B.text, border: `1.5px solid ${B.border}` }}>{text}</span>;
}

function RequestRow({ item }) {
  const done = item.status === "done";
  return (
    <li style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 0", borderTop: `1px solid ${B.border}`, flexWrap: "wrap" }}>
      <div style={{ flex: "1 1 240px", minWidth: 0, display: "flex", flexDirection: "column", gap: 2 }}>
        <span style={{ fontSize: 16, fontWeight: 600, lineHeight: 1.35, color: done ? B.textSub : B.text }}>{item.title}</span>
        <span style={{ fontSize: 13, color: B.textSub }}>
          {done && item.doneAt ? `Finished ${shortDate(item.doneAt)}` : item.requestedAt ? `Requested ${shortDate(item.requestedAt)}` : ""}
        </span>
      </div>
      <StatusPill status={item.status} />
    </li>
  );
}

// One project (or "Other requests") with its stage and requests.
function RequestGroup({ title, issueNo, stage, items }) {
  const [showAllDone, setShowAllDone] = useState(false);
  const sorted = [...items].sort((a, b) => (ORDER[a.status] ?? 9) - (ORDER[b.status] ?? 9)
    || (a.status === "done" ? String(b.doneAt).localeCompare(String(a.doneAt)) : String(a.requestedAt).localeCompare(String(b.requestedAt))));
  const open = sorted.filter(i => i.status !== "done");
  const done = sorted.filter(i => i.status === "done");
  const doneShown = showAllDone ? done : done.slice(0, DONE_SHOWN);

  return (
    <article style={{ background: B.white, border: `1px solid ${B.border}`, borderTop: `4px solid ${B.text}`, padding: "16px 20px", display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "baseline", flexWrap: "wrap" }}>
        <h3 style={{ margin: 0, fontSize: 19, fontWeight: 800 }}>{title}</h3>
        <span style={label}>{issueNo ? `#${issueNo} · ` : ""}{open.length} open</span>
      </div>
      {stage && <StageBar stage={stage} />}
      {items.length === 0
        ? <p style={{ margin: 0, fontSize: 14, color: B.textSub }}>Nothing on the list here right now.</p>
        : (
          <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
            {open.map(i => <RequestRow key={i.id} item={i} />)}
            {doneShown.map(i => <RequestRow key={i.id} item={i} />)}
          </ul>
        )}
      {done.length > DONE_SHOWN && (
        <button type="button" onClick={() => setShowAllDone(v => !v)} aria-expanded={showAllDone}
          style={{ ...btnLine, alignSelf: "flex-start", minHeight: 36, fontSize: 12 }}>
          {showAllDone ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          {showAllDone ? "Show fewer" : `Show ${done.length - DONE_SHOWN} more finished`}
        </button>
      )}
    </article>
  );
}

function Summary({ items }) {
  const count = (s) => items.filter(i => i.status === s).length;
  const stats = [
    { key: "doing",   n: count("doing") },
    { key: "todo",    n: count("todo") },
    { key: "blocked", n: count("blocked") },
    { key: "done",    n: count("done") },
  ].filter(s => s.n > 0 || s.key === "doing" || s.key === "todo");
  return (
    <div style={{ display: "grid", gridTemplateColumns: `repeat(${stats.length}, minmax(0, 1fr))`, border: `2px solid ${B.text}`, background: B.white }}>
      {stats.map((s, i) => (
        <div key={s.key} style={{ padding: "10px 12px", borderLeft: i ? `2px solid ${B.text}` : 0, display: "flex", flexDirection: "column", gap: 2 }}>
          <span style={{ fontFamily: FONT.display, fontSize: 28, lineHeight: 1, color: s.key === "doing" ? B.accent : B.text }}>{s.n}</span>
          <span style={{ ...label, fontSize: 12 }}>{CLIENT_STATUS[s.key]}</span>
        </div>
      ))}
    </div>
  );
}

function StatusList({ projects, items, received, contactName }) {
  const byProject = projects.map(p => ({ key: p.id, title: p.name, issueNo: p.issueNo, stage: p.stage, items: items.filter(i => i.projectId === p.id) }));
  const loose = items.filter(i => !projects.some(p => p.id === i.projectId));
  const nothing = items.length === 0 && received.length === 0;

  return (
    <section aria-labelledby="pl-status" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
        <h2 id="pl-status" style={{ margin: 0, fontFamily: FONT.display, fontWeight: 400, fontSize: 26 }}>Where things stand</h2>
        <p style={{ margin: 0, fontSize: 15, color: B.textSub, lineHeight: 1.5 }}>
          Everything you've asked for{contactName ? `, ${contactName},` : ""} and where it is. Nick updates this as he works.
          “On hold” means it's paused, usually waiting on a file or an answer, and Nick will reach out.
        </p>
      </div>

      {items.length > 0 && <Summary items={items} />}

      {received.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <span style={{ ...label, color: B.text, fontSize: 14 }}>Just received</span>
          <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 8 }}>
            {received.map(r => (
              <li key={r.id} style={{ background: B.white, border: `2px dashed ${B.border}`, padding: "12px 16px", display: "flex", gap: 12, alignItems: "flex-start" }}>
                <Inbox size={18} color={B.accent} aria-hidden="true" style={{ flexShrink: 0, marginTop: 2 }} />
                <div style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 0 }}>
                  <span style={{ fontSize: 15, lineHeight: 1.5, overflowWrap: "anywhere", display: "-webkit-box", WebkitLineClamp: 3, WebkitBoxOrient: "vertical", overflow: "hidden" }}>“{r.message}”</span>
                  <span style={{ fontSize: 13, color: B.textSub }}>Sent {shortDate(r.createdAt) || "just now"} · Nick is looking at it and will add it to the list</span>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {nothing && projects.length === 0 && (
        <div style={{ border: `2px dashed ${B.border}`, padding: 22, color: B.textSub, fontSize: 15, lineHeight: 1.5, textAlign: "center" }}>
          Nothing on the list yet. Send an update above, and you'll be able to follow it here.
        </div>
      )}

      {byProject.map(g => <RequestGroup key={g.key} title={g.title} issueNo={g.issueNo} stage={g.stage} items={g.items} />)}
      {loose.length > 0 && <RequestGroup title={projects.length ? "Other requests" : "Your requests"} items={loose} />}
    </section>
  );
}

export default function ClientPage({ token }) {
  const [state, setState] = useState({ status: "loading" });
  const [sent, setSent]   = useState(null);
  const [formOpen, setFormOpen] = useState(false);
  // Updates sent from this page, shown under "Just received" right away.
  const [justSent, setJustSent] = useState([]);

  useEffect(() => {
    let alive = true;
    fetch(`/api/client?token=${encodeURIComponent(token)}`)
      .then(async r => {
        const data = await r.json().catch(() => ({}));
        if (!alive) return;
        if (r.status === 404) setState({ status: "notfound" });
        else if (!r.ok || !data.client) setState({ status: "error" }); // no client = not our API (e.g. Vite dev serving index.html)
        else setState({ status: "ready", ...data });
      })
      .catch(() => alive && setState({ status: "error" }));
    return () => { alive = false; };
  }, [token]);

  useEffect(() => {
    if (state.status === "ready") document.title = `${state.client.name} · Project updates`;
  }, [state]);

  const shell = (children) => (
    <div style={{ minHeight: "100vh", background: B.offWhite, color: B.text, fontFamily: FONT.body, padding: "40px 20px 64px" }}>
      <div style={{ maxWidth: 780, margin: "0 auto", display: "flex", flexDirection: "column", gap: 28 }}>{children}</div>
    </div>
  );

  if (state.status === "loading") return shell(<div style={label}>Loading your projects…</div>);
  if (state.status === "notfound") return shell(<p style={{ fontSize: 17 }}>{ERRORS.not_found}</p>);
  if (state.status === "error") return shell(<p style={{ fontSize: 17 }}>We couldn't load this page. Please refresh, or try again in a few minutes.</p>);

  const { client, projects } = state;
  const items    = state.items || [];
  const received = [...justSent, ...(state.received || [])];

  return shell(<>
    <header style={{ borderBottom: `3px solid ${B.text}`, paddingBottom: 14 }}>
      <div style={label}>Project updates for</div>
      <h1 style={{ margin: "4px 0 0", fontFamily: FONT.display, fontWeight: 400, fontSize: "clamp(32px, 6vw, 44px)", lineHeight: 1.05, overflowWrap: "anywhere" }}>{client.name}</h1>
    </header>

    {sent ? (
      <section aria-live="polite" style={{ background: B.white, border: `2px solid ${B.accent}`, padding: 24, display: "flex", flexDirection: "column", gap: 14 }}>
        <h2 style={{ margin: 0, fontFamily: FONT.display, fontWeight: 400, fontSize: 26, color: B.accent }}>Got it. Thanks!</h2>
        <p style={{ margin: 0, fontSize: 16, lineHeight: 1.5 }}>Your update reached Nick{sent.project ? ` for ${sent.project.name}` : ""}. You'll see it under “Just received” below until he adds it to the list.</p>
        <button type="button" style={{ ...btnLine, alignSelf: "flex-start" }} onClick={() => { setSent(null); setFormOpen(true); }}>Send another update</button>
      </section>
    ) : (
      <section style={{ background: B.white, border: `1px solid ${B.border}`, padding: 24, display: "flex", flexDirection: "column", gap: 16 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <h2 style={{ margin: 0, fontFamily: FONT.display, fontWeight: 400, fontSize: 24 }}>Need something?</h2>
          {!formOpen && <button type="button" style={btnBrand} onClick={() => setFormOpen(true)}>Send an update</button>}
        </div>
        {formOpen
          ? <UpdateForm token={token} projects={projects} onSent={(s) => {
              setSent(s);
              setJustSent(list => [{ id: `sent-${Date.now()}`, message: s.message.slice(0, 280), projectId: s.project?.id || null, createdAt: new Date().toISOString() }, ...list]);
              setFormOpen(false);
            }} />
          : <p style={{ margin: 0, color: B.textSub, fontSize: 15 }}>Need a change, found a bug, or have new content? Send it here and it goes straight to Nick.</p>}
      </section>
    )}

    <StatusList projects={projects} items={items} received={received} contactName={client.contactName} />

    <footer style={{ ...label, textAlign: "center", color: B.muted }}>Phaseline · Nick Garcia</footer>
  </>);
}
