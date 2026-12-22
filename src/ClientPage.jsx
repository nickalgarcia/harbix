// src/ClientPage.jsx
// What a client sees at their private link (/c/<token>): a form to send an
// update (with an optional page and files: screenshots of the issue or
// project assets), and a status list of what they've asked for: each request's title
// and where it stands (Up next, In progress, On hold, Done), grouped by
// project. No notes, descriptions or internal details ever reach this page;
// /api/client only sends safe fields. No login, no email.
// After a send, if the AI found the update too vague to act on, the
// confirmation shows one follow-up question (skippable); the answer is
// saved on the same update (/api/follow-up).
// At the top: "We need from you" (what Nick is waiting on, written by him
// for the client, each with a "Send it" that opens the form for that
// project) and "This week" (Nick's update, once he's published it).

import { useEffect, useRef, useState } from "react";
import { B, FONT } from "./theme";
import { label, input, btnBrand, btnLine } from "./ui";
import { Check, Clock, PauseCircle, Inbox, ChevronDown, ChevronUp, Image as ImageIcon, FileText, X, Paperclip, Hourglass, Newspaper, ArrowRight } from "lucide-react";
import { STAGES, stageIndex, CLIENT_STATUS, UPLOADS, maxBytesFor, formatBytes, isImageType } from "./catalog";

const ERRORS = {
  rate_limited:     "That's a lot of updates in a minute. Wait a moment and try again.",
  message_required: "Write a few words about what you need first.",
  message_too_long: "That message is too long. Try splitting it into two updates.",
  not_found:        "This link isn't active anymore. Please contact Nick for a new one.",
  too_many_files:   `You can attach up to ${UPLOADS.maxFiles} files to one update.`,
  file_too_big:     "One of the files is too big. Images can be up to 10 MB and PDFs up to 20 MB.",
  bad_file_type:    "Files have to be images (PNG, JPEG, WebP, GIF) or PDFs.",
  bad_files:        "Something's off with the attached files. Remove them and add them again.",
  unknown_page:     "That page isn't on the list anymore. Refresh and pick it again.",
};

const PURPOSE_LABEL = { screenshot: "Screenshot", asset: "Project file" };

// How long the confirmation keeps checking for a follow-up question, and how often.
const ASK_WAIT_MS  = 30_000;
const ASK_EVERY_MS = 2_500;
const MAX_ANSWER   = 1000;

const ANSWER_ERRORS = {
  answer_required:  "Write a few words first, or skip it.",
  answer_too_long:  `Keep it under ${MAX_ANSWER} characters.`,
  already_answered: "This one's already been answered. Thanks!",
  too_late:         "This question has expired. Send a new update if there's more to add.",
  rate_limited:     "Wait a moment and try again.",
};

// The one follow-up question for a just-sent update, if there is one.
// Shows nothing while it checks, or when there's nothing to ask.
// onAsking(true) while the question is up, so the confirmation around it
// can make the question the next step; onAsking(false) once it's answered,
// skipped or gone.
function FollowUpQuestion({ token, letterId, onAsking }) {
  const [phase, setPhase]       = useState("waiting"); // waiting | ask | sending | answered | done
  const [question, setQuestion] = useState("");
  const [answer, setAnswer]     = useState("");
  const [error, setError]       = useState("");

  useEffect(() => {
    if (!letterId) return;
    let alive = true;
    let timer;
    const until = Date.now() + ASK_WAIT_MS;
    const check = async () => {
      try {
        const r = await fetch(`/api/follow-up?token=${encodeURIComponent(token)}&letterId=${encodeURIComponent(letterId)}`);
        const data = await r.json().catch(() => ({}));
        if (!alive) return;
        if (r.ok && data.status === "ask" && data.question) { setQuestion(data.question); setPhase("ask"); onAsking(true); return; }
        if (r.ok && data.status === "none") { setPhase("done"); return; }
      } catch { /* keep trying until the wait is up */ }
      if (!alive) return;
      if (Date.now() < until) timer = setTimeout(check, ASK_EVERY_MS);
      else setPhase("done");
    };
    timer = setTimeout(check, ASK_EVERY_MS);
    return () => { alive = false; clearTimeout(timer); };
  }, [token, letterId, onAsking]);

  const send = async (skip) => {
    if (!skip && !answer.trim()) { setError(ANSWER_ERRORS.answer_required); return; }
    setPhase("sending"); setError("");
    try {
      const r = await fetch("/api/follow-up", {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify(skip ? { token, letterId, skip: true } : { token, letterId, answer }),
      });
      const data = await r.json().catch(() => ({}));
      if (skip) { setPhase("done"); onAsking(false); return; }
      if (r.ok && data.ok) { setPhase("answered"); onAsking(false); return; }
      if (data.error === "already_answered" || data.error === "too_late") { setError(ANSWER_ERRORS[data.error]); setPhase("done"); onAsking(false); return; }
      setError(ANSWER_ERRORS[data.error] || "That didn't go through. Try again.");
      setPhase("ask");
    } catch {
      if (skip) { setPhase("done"); onAsking(false); return; }
      setError("That didn't go through. Try again.");
      setPhase("ask");
    }
  };

  if (phase === "answered") {
    return <p style={{ margin: 0, fontSize: 15, color: B.accent, display: "flex", gap: 6, alignItems: "center" }}><Check size={16} aria-hidden="true" />Thanks, that helps. Nick will see your answer with your update.</p>;
  }
  if (phase === "done") return error ? <p style={{ margin: 0, fontSize: 15, color: B.textSub }}>{error}</p> : null;
  if (phase === "waiting") return null;

  const busy = phase === "sending";
  return (
    <div role="group" aria-labelledby="pl-followup" style={{ background: B.newsprint, borderLeft: `6px solid ${B.streetlight}`, padding: "16px 18px", display: "flex", flexDirection: "column", gap: 10 }}>
      <p id="pl-followup" style={{ margin: 0, fontSize: 19, lineHeight: 1.45, fontWeight: 700, overflowWrap: "anywhere" }}>{question}</p>
      <textarea aria-label="Your answer" value={answer} onChange={e => setAnswer(e.target.value)} rows={3} maxLength={MAX_ANSWER} disabled={busy}
        placeholder="A few words is plenty." style={{ ...input, resize: "vertical", lineHeight: 1.5 }} />
      {error && <div role="alert" style={{ fontSize: 14, color: B.redText }}>{error}</div>}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button type="button" style={{ ...btnBrand, opacity: busy ? 0.7 : 1 }} disabled={busy} onClick={() => send(false)}>{busy ? "Sending…" : "Send answer"}</button>
        <button type="button" style={btnLine} disabled={busy} onClick={() => send(true)}>Skip</button>
      </div>
      <span style={{ fontSize: 13, color: B.textSub }}>Optional. Your update is already sent either way.</span>
    </div>
  );
}

// Upload one file to its signed URL. True if Storage took it.
async function put(upload, file) {
  try {
    const r = await fetch(upload.url, { method: "PUT", headers: upload.headers, body: file });
    return r.ok;
  } catch { return false; }
}

// Tell the server the uploads are done, so it checks them and starts the
// drafting. One retry. Returns { ready, missing } or null.
async function finishUploads(token, letterId) {
  for (let i = 0; i < 2; i++) {
    try {
      const r = await fetch("/api/submit-files", {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({ token, letterId }),
      });
      const data = await r.json().catch(() => ({}));
      if (r.ok && data.ok) return { ready: data.ready || 0, missing: data.missing || 0 };
    } catch { /* try again */ }
  }
  return null;
}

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

function FileList({ files, onRemove, disabled }) {
  if (!files.length) return null;
  return (
    <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 6 }}>
      {files.map(f => (
        <li key={f.key} style={{ display: "flex", alignItems: "center", gap: 10, background: B.offWhite, border: `1px solid ${B.border}`, padding: "6px 6px 6px 10px" }}>
          {isImageType(f.file.type) ? <ImageIcon size={18} color={B.accent} aria-hidden="true" /> : <FileText size={18} color={B.accent} aria-hidden="true" />}
          <span style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column" }}>
            <span style={{ fontSize: 14, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{f.file.name}</span>
            <span style={{ ...label, fontSize: 11 }}>{PURPOSE_LABEL[f.purpose]} · {formatBytes(f.file.size)}</span>
          </span>
          <button type="button" onClick={() => onRemove(f.key)} disabled={disabled} aria-label={`Remove ${f.file.name}`}
            style={{ minWidth: 40, minHeight: 40, border: 0, background: "none", cursor: "pointer", color: B.textSub, display: "inline-flex", alignItems: "center", justifyContent: "center" }}><X size={16} /></button>
        </li>
      ))}
    </ul>
  );
}

function UpdateForm({ token, projects, onSent, initialProjectId, focusMessage }) {
  const [projectId, setProjectId] = useState(() =>
    projects.some(p => p.id === initialProjectId) ? initialProjectId : projects.length === 1 ? projects[0].id : "");
  const [pageId, setPageId]       = useState("");
  const [fromName, setFromName]   = useState("");
  const [message, setMessage]     = useState("");
  const [files, setFiles]         = useState([]); // { key, file, purpose }
  const [fileNote, setFileNote]   = useState("");
  const [website, setWebsite]     = useState(""); // honeypot
  const [sending, setSending]     = useState(false);
  const [progress, setProgress]   = useState("");
  const [error, setError]         = useState("");
  const shotInput  = useRef(null);
  const assetInput = useRef(null);

  const project = projects.find(p => p.id === projectId) || null;
  const pages   = project?.pages || [];

  const addFiles = (purpose) => (e) => {
    const picked = Array.from(e.target.files || []);
    e.target.value = ""; // so picking the same file again still fires
    const problems = [];
    const ok = [];
    for (const file of picked) {
      if (!UPLOADS.types.includes(file.type)) problems.push(`${file.name} isn't a PNG, JPEG, WebP, GIF or PDF.`);
      else if (file.size > maxBytesFor(file.type)) problems.push(`${file.name} is too big (${file.type === "application/pdf" ? "PDFs can be up to 20 MB" : "images can be up to 10 MB"}).`);
      else if (file.size === 0) problems.push(`${file.name} is empty.`);
      else ok.push(file);
    }
    const room = Math.max(0, UPLOADS.maxFiles - files.length);
    if (ok.length > room) problems.push(`You can attach up to ${UPLOADS.maxFiles} files to one update.`);
    const added = ok.slice(0, room).map(file => ({ key: crypto.randomUUID(), file, purpose }));
    setFiles(list => [...list, ...added]);
    setFileNote(problems.join(" "));
  };
  const removeFile = (key) => { setFiles(list => list.filter(f => f.key !== key)); setFileNote(""); };

  const send = async (e) => {
    e.preventDefault();
    if (!message.trim()) { setError(ERRORS.message_required); return; }
    setSending(true); setError(""); setProgress("");
    let data;
    try {
      const r = await fetch("/api/submit", {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({
          token, projectId: projectId || null, pageId: pageId || null, fromName, message, website,
          files: files.map(f => ({ name: f.file.name, type: f.file.type, size: f.file.size, purpose: f.purpose })),
        }),
      });
      data = await r.json().catch(() => ({}));
      if (!r.ok || !data.ok) throw new Error(data.error || "save_failed");
    } catch (err) {
      setError(ERRORS[err.message] || "Something went wrong and your update wasn't sent. Please try again.");
      setSending(false);
      return;
    }

    // The update is saved. Now the files, straight to storage.
    let sent = 0;
    let failed = data.filesFailed ? files.length : 0;
    const uploads = Array.isArray(data.uploads) ? data.uploads : [];
    if (uploads.length) {
      let done = 0;
      setProgress(`Uploading files: 0 of ${uploads.length}`);
      const results = await Promise.all(uploads.map(async (u, i) => {
        const ok = await put(u, files[i].file);
        done += 1;
        setProgress(`Uploading files: ${done} of ${uploads.length}`);
        return ok;
      }));
      setProgress("Finishing up…");
      const checked = await finishUploads(token, data.id);
      sent   = checked ? checked.ready : results.filter(Boolean).length;
      failed = checked ? checked.missing : results.filter(ok => !ok).length;
    }
    onSent({ letterId: data.id || null, message: message.trim(), project, files: sent, failedFiles: failed });
  };

  const fileButton = { ...btnLine, minHeight: 40, fontSize: 12, textTransform: "none", letterSpacing: 0 };

  return (
    <form onSubmit={send} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {projects.length > 1 && (
        <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <span style={label}>Which project?</span>
          <select style={input} value={projectId} onChange={e => { setProjectId(e.target.value); setPageId(""); }}>
            <option value="">Not sure / general</option>
            {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
      )}
      {pages.length > 0 && (
        <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <span style={label}>Which page? (optional)</span>
          <select style={input} value={pageId} onChange={e => setPageId(e.target.value)}>
            <option value="">Not sure</option>
            {pages.map(pg => <option key={pg.id} value={pg.id}>{pg.name}</option>)}
          </select>
        </label>
      )}
      <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <span style={label}>What do you need?</span>
        <textarea value={message} onChange={e => setMessage(e.target.value)} rows={6} maxLength={4000} autoFocus={!!focusMessage}
          placeholder="Describe the change in your own words. For example: can we swap the photo at the top of the homepage?"
          style={{ ...input, resize: "vertical", lineHeight: 1.5 }} />
      </label>

      <fieldset style={{ border: `1.5px dashed ${B.border}`, borderRadius: 4, margin: 0, minWidth: 0, padding: "12px 14px", display: "flex", flexDirection: "column", gap: 10 }}>
        <legend style={{ ...label, padding: "0 4px", display: "inline-flex", alignItems: "center", gap: 4 }}><Paperclip size={12} aria-hidden="true" />Attach files (optional)</legend>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button type="button" style={fileButton} disabled={sending || files.length >= UPLOADS.maxFiles} onClick={() => shotInput.current?.click()}>
            <ImageIcon size={15} aria-hidden="true" />Screenshot of the issue
          </button>
          <button type="button" style={fileButton} disabled={sending || files.length >= UPLOADS.maxFiles} onClick={() => assetInput.current?.click()}>
            <FileText size={15} aria-hidden="true" />Project file: style guide, mockup, logo
          </button>
          <input ref={shotInput} type="file" accept={UPLOADS.images} multiple hidden onChange={addFiles("screenshot")} />
          <input ref={assetInput} type="file" accept={UPLOADS.any} multiple hidden onChange={addFiles("asset")} />
        </div>
        <span style={{ fontSize: 13, color: B.textSub }}>Images or PDFs. Up to {UPLOADS.maxFiles} files; images up to 10 MB, PDFs up to 20 MB.</span>
        <FileList files={files} onRemove={removeFile} disabled={sending} />
        {fileNote && <div role="alert" style={{ fontSize: 14, color: B.redText }}>{fileNote}</div>}
      </fieldset>

      <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <span style={label}>Your name (optional)</span>
        <input style={input} value={fromName} onChange={e => setFromName(e.target.value)} maxLength={100} autoComplete="name" />
      </label>
      {/* Honeypot: hidden from people, tempting to bots */}
      <div aria-hidden="true" style={{ position: "absolute", left: "-10000px", width: 1, height: 1, overflow: "hidden" }}>
        <label>Website<input tabIndex={-1} autoComplete="off" value={website} onChange={e => setWebsite(e.target.value)} /></label>
      </div>
      {error && <div role="alert" style={{ background: B.redBg, color: B.redText, padding: "10px 14px", borderRadius: 4, fontSize: 15 }}>{error}</div>}
      <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <button type="submit" style={{ ...btnBrand, opacity: sending ? 0.7 : 1 }} disabled={sending}>
          {sending ? "Sending…" : "Send update"}
        </button>
        {progress && <span role="status" style={{ fontSize: 14, color: B.textSub }}>{progress}</span>}
      </div>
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

// ── We need from you ──────────────────────────────────────────
function Needs({ needs, projects, onReply }) {
  const projectName = (id) => projects.find(p => p.id === id)?.name;
  return (
    <section aria-labelledby="pl-needs" style={{ background: B.newsprint, borderLeft: `6px solid ${B.streetlight}`, padding: "18px 20px", display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <Hourglass size={20} aria-hidden="true" />
        <h2 id="pl-needs" style={{ margin: 0, fontFamily: FONT.display, fontWeight: 400, fontSize: 24 }}>We need from you</h2>
      </div>
      <p style={{ margin: 0, fontSize: 15, color: B.textSub, lineHeight: 1.5 }}>
        {needs.length === 1 ? "Nick is waiting on this to keep going." : "Nick is waiting on these to keep going."} Send it with an update, files included.
      </p>
      <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 8 }}>
        {needs.map(n => {
          const where = [projectName(n.projectId), n.title].filter(Boolean).join(" · ");
          return (
            <li key={n.id} style={{ background: B.white, border: `1px solid ${B.border}`, padding: "12px 14px", display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
              <div style={{ flex: "1 1 260px", minWidth: 0, display: "flex", flexDirection: "column", gap: 4 }}>
                <span style={{ fontSize: 17, fontWeight: 700, lineHeight: 1.4, overflowWrap: "anywhere" }}>{n.ask}</span>
                <span style={{ fontSize: 13, color: B.textSub }}>{where}{where && n.since ? " · " : ""}{n.since ? `Asked ${shortDate(n.since)}` : ""}</span>
              </div>
              <button type="button" style={{ ...btnBrand, minHeight: 40 }} onClick={() => onReply(n)}>Send it<ArrowRight size={15} aria-hidden="true" /></button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

// ── This week (Nick's published update) ───────────────────────
function ThisWeek({ blurb }) {
  return (
    <section aria-labelledby="pl-week" style={{ background: B.white, border: `1px solid ${B.border}`, borderTop: `4px solid ${B.accent}`, padding: "16px 20px", display: "flex", flexDirection: "column", gap: 8 }}>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
        <h2 id="pl-week" style={{ margin: 0, fontFamily: FONT.display, fontWeight: 400, fontSize: 22, display: "flex", alignItems: "center", gap: 8 }}>
          <Newspaper size={18} aria-hidden="true" />This week
        </h2>
        <span style={label}>From Nick · {shortDate(blurb.publishedAt)}</span>
      </div>
      <p style={{ margin: 0, fontSize: 16, lineHeight: 1.6, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{blurb.text}</p>
    </section>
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
  // A follow-up question is waiting on the confirmation screen.
  const [asking, setAsking] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  // Updates sent from this page, shown under "Just received" right away.
  const [justSent, setJustSent] = useState([]);
  // "Send it" on something Nick needs: the form opens on that project.
  const [reply, setReply] = useState({ n: 0, projectId: "" });
  const formRef = useRef(null);
  const openFor = (need) => {
    // A form that's already open keeps what they've typed; just go to it.
    if (sent || !formOpen) {
      setSent(null);
      setAsking(false);
      setReply(r => ({ n: r.n + 1, projectId: need.projectId || "" }));
      setFormOpen(true);
    }
    requestAnimationFrame(() => formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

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
  const needs    = state.needs || [];

  return shell(<>
    <header style={{ borderBottom: `3px solid ${B.text}`, paddingBottom: 14 }}>
      <div style={label}>Project updates for</div>
      <h1 style={{ margin: "4px 0 0", fontFamily: FONT.display, fontWeight: 400, fontSize: "clamp(32px, 6vw, 44px)", lineHeight: 1.05, overflowWrap: "anywhere" }}>{client.name}</h1>
    </header>

    {needs.length > 0 && <Needs needs={needs} projects={projects} onReply={openFor} />}
    {state.blurb?.text && <ThisWeek blurb={state.blurb} />}

    {sent ? (
      <section aria-live="polite" style={{ background: B.white, border: `2px solid ${B.accent}`, padding: 24, display: "flex", flexDirection: "column", gap: 14 }}>
        <h2 style={{ margin: 0, fontFamily: FONT.display, fontWeight: 400, fontSize: 26, color: B.accent }}>{asking ? "Got it. One quick question." : "Got it. Thanks!"}</h2>
        <p style={{ margin: 0, fontSize: 16, lineHeight: 1.5 }}>
          Your update reached Nick{sent.project ? ` for ${sent.project.name}` : ""}{sent.files ? `, with ${sent.files === 1 ? "1 file" : `${sent.files} files`}` : ""}.{" "}
          {asking
            ? "Answer this so he can get started, or skip it."
            : "You'll see it under “Just received” below until he adds it to the list."}
        </p>
        {sent.failedFiles > 0 && (
          <div role="alert" style={{ background: B.redBg, color: B.redText, padding: "10px 14px", borderRadius: 4, fontSize: 15, lineHeight: 1.5 }}>
            {sent.failedFiles === 1 ? "1 file didn't upload." : `${sent.failedFiles} files didn't upload.`} Your message still went through. Try sending {sent.failedFiles === 1 ? "it" : "them"} again in a new update.
          </div>
        )}
        <FollowUpQuestion key={sent.letterId} token={token} letterId={sent.letterId} onAsking={setAsking} />
        {!asking && <button type="button" style={{ ...btnLine, alignSelf: "flex-start" }} onClick={() => { setSent(null); setAsking(false); setFormOpen(true); }}>Send another update</button>}
      </section>
    ) : (
      <section ref={formRef} style={{ background: B.white, border: `1px solid ${B.border}`, padding: 24, display: "flex", flexDirection: "column", gap: 16, scrollMarginTop: 16 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <h2 style={{ margin: 0, fontFamily: FONT.display, fontWeight: 400, fontSize: 24 }}>Need something?</h2>
          {!formOpen && <button type="button" style={btnBrand} onClick={() => setFormOpen(true)}>Send an update</button>}
        </div>
        {formOpen
          ? <UpdateForm key={reply.n} token={token} projects={projects} initialProjectId={reply.projectId} focusMessage={reply.n > 0} onSent={(s) => {
              setSent(s);
              setAsking(false);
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
