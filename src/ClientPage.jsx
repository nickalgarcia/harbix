// src/ClientPage.jsx
// What a client sees at their private link (/c/<token>): where each of their
// projects stands, and a form to send an update. No login, no email: a
// confirmation screen tells them it arrived. Clean and client-facing.

import { useEffect, useState } from "react";
import { B, FONT } from "./theme";
import { label, input, btnBrand, btnLine } from "./ui";
import { STAGES, stageIndex } from "./catalog";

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

export default function ClientPage({ token }) {
  const [state, setState] = useState({ status: "loading" });
  const [sent, setSent]   = useState(null);
  const [formOpen, setFormOpen] = useState(false);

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

  const shell = (children) => (
    <div style={{ minHeight: "100vh", background: B.offWhite, color: B.text, fontFamily: FONT.body, padding: "40px 20px 64px" }}>
      <div style={{ maxWidth: 720, margin: "0 auto", display: "flex", flexDirection: "column", gap: 28 }}>{children}</div>
    </div>
  );

  if (state.status === "loading") return shell(<div style={label}>Loading your projects…</div>);
  if (state.status === "notfound") return shell(<p style={{ fontSize: 17 }}>{ERRORS.not_found}</p>);
  if (state.status === "error") return shell(<p style={{ fontSize: 17 }}>We couldn't load this page. Please refresh, or try again in a few minutes.</p>);

  const { client, projects } = state;

  return shell(<>
    <header style={{ borderBottom: `3px solid ${B.text}`, paddingBottom: 14 }}>
      <div style={label}>Project updates for</div>
      <h1 style={{ margin: "4px 0 0", fontFamily: FONT.display, fontWeight: 400, fontSize: 40, lineHeight: 1.05 }}>{client.name}</h1>
    </header>

    {sent ? (
      <section aria-live="polite" style={{ background: B.white, border: `2px solid ${B.accent}`, padding: 24, display: "flex", flexDirection: "column", gap: 14 }}>
        <h2 style={{ margin: 0, fontFamily: FONT.display, fontWeight: 400, fontSize: 26, color: B.accent }}>Got it. Thanks!</h2>
        <p style={{ margin: 0, fontSize: 16, lineHeight: 1.5 }}>Your update reached Nick{sent.project ? ` for ${sent.project.name}` : ""}. Here's what you sent:</p>
        <blockquote style={{ margin: 0, padding: "12px 16px", background: B.newsprint, borderLeft: `4px solid ${B.accent}`, whiteSpace: "pre-wrap", fontSize: 15, lineHeight: 1.5 }}>{sent.message}</blockquote>
        <button type="button" style={{ ...btnLine, alignSelf: "flex-start" }} onClick={() => { setSent(null); setFormOpen(true); }}>Send another update</button>
      </section>
    ) : (
      <section style={{ background: B.white, border: `1px solid ${B.border}`, padding: 24, display: "flex", flexDirection: "column", gap: 16 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <h2 style={{ margin: 0, fontFamily: FONT.display, fontWeight: 400, fontSize: 24 }}>Need something?</h2>
          {!formOpen && <button type="button" style={btnBrand} onClick={() => setFormOpen(true)}>Send an update</button>}
        </div>
        {formOpen
          ? <UpdateForm token={token} projects={projects} onSent={(s) => { setSent(s); setFormOpen(false); }} />
          : <p style={{ margin: 0, color: B.textSub, fontSize: 15 }}>Need a change, found a bug, or have new content? Send it here and it goes straight to Nick.</p>}
      </section>
    )}

    <section style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <h2 style={{ margin: 0, fontFamily: FONT.display, fontWeight: 400, fontSize: 24 }}>Where things stand</h2>
      {projects.length === 0 && <p style={{ margin: 0, color: B.textSub }}>No projects are listed yet.</p>}
      {projects.map(p => (
        <article key={p.id} style={{ background: B.white, border: `1px solid ${B.border}`, padding: "16px 20px", display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "baseline" }}>
            <strong style={{ fontSize: 18 }}>{p.name}</strong>
            {p.issueNo ? <span style={label}>#{p.issueNo}</span> : null}
          </div>
          <StageBar stage={p.stage} />
        </article>
      ))}
    </section>

    <footer style={{ ...label, textAlign: "center", color: B.muted }}>Phaseline · Nick Garcia</footer>
  </>);
}
