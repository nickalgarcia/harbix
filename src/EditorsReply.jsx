// src/EditorsReply.jsx
// "Editor's reply": the AI-drafted panels under a letter. Each draft can be
// accepted (becomes a panel in its issue), edited first, or dismissed.
// A draft names the page it's about (with a link to it on the live site)
// and why, quoting the letter; "Page unclear" when the AI couldn't tell.
// Panels made from a letter show on the client's page by default (see
// shownToClient in catalog.js); the drawer's "Show to client" switch can hide one.
// Each draft carries a size guess (Quick fix / Half day / Bigger). When the
// AI thinks a draft is the same work as one of the client's open panels, the
// card suggests "Add as note to <panel>" instead of a new panel.

import { useEffect, useState } from "react";
import { doc, increment, runTransaction, serverTimestamp } from "firebase/firestore";
import { Check, Pencil, X, Sparkles, ExternalLink, HelpCircle, StickyNote } from "lucide-react";
import { auth, db } from "./firebase";
import { B, FONT } from "./theme";
import { label, input, btnInk, btnLine, btnBrand } from "./ui";
import { PANEL_TYPES, URGENCY, SIZES, labelFor, pagesOf, pageUrlFor, matchPage, todayISO } from "./catalog";

// Drafting is capped at 60s on the server, so a letter still pending after
// this long was cut off. Offer a retry instead of waiting forever.
const STALE_MS = 2 * 60 * 1000;

const small = { minHeight: 36, padding: "0 12px", fontSize: 12 };

function tag(bg, fg, border = bg) {
  return { fontFamily: FONT.lettering, fontWeight: 700, fontSize: 11, letterSpacing: "0.06em", textTransform: "uppercase",
    padding: "2px 7px", background: bg, color: fg, border: `1.5px solid ${border}`, borderRadius: 2, whiteSpace: "nowrap" };
}

function issueName(projects, id) {
  const p = projects.find(x => x.id === id);
  return p ? `#${p.issueNo} ${p.name}` : "No issue";
}

// Change one pending draft, plus any extra writes, all or nothing. Reads the
// letter fresh: a redraft or another tab may have changed it since render.
// Once no drafts are pending and at least one was accepted or added as a
// note, the letter is read.
function commitDraft(letter, draftId, change, extra) {
  const ref = doc(db, "submissions", letter.id);
  return runTransaction(db, async tx => {
    const fresh   = (await tx.get(ref)).data();
    const current = fresh?.ai?.drafts?.find(d => d.id === draftId);
    if (current?.state !== "pending") {
      throw Object.assign(new Error("draft is no longer pending"), { code: "draft-changed" });
    }
    const drafts = fresh.ai.drafts.map(d => d.id === draftId ? { ...d, ...change(current) } : d);
    const update = { "ai.drafts": drafts, updatedAt: serverTimestamp() };
    const settled = !drafts.some(d => d.state === "pending") && drafts.some(d => d.state === "accepted" || d.state === "noted");
    if (settled && fresh.status === "new") update.status = "read";
    tx.update(ref, update);
    if (extra) extra(tx);
  });
}

const dismiss = (letter, draft) => commitDraft(letter, draft.id, () => ({ state: "dismissed" }));

// The panel id comes from the letter and draft, so one draft can only ever
// make one panel. aiTitle keeps Claude's wording so a redraft can match it.
function accept(letter, draft) {
  const panelRef = doc(db, "panels", `${letter.id}_${draft.id}`);
  return commitDraft(letter, draft.id, current => ({ ...draft, aiTitle: current.title, state: "accepted", panelId: panelRef.id }), tx => {
    tx.set(panelRef, {
      clientId:        letter.clientId,
      projectId:       draft.projectId || null,
      title:           draft.title,
      details:         draft.details || "",
      type:            draft.type,
      urgency:         draft.urgency,
      status:          "todo",
      statusAt:        serverTimestamp(),
      visibleToClient: false,
      sourceLetterId:  letter.id,
      noteCount:       0,
      ...(draft.pageName ? { pageName: String(draft.pageName).slice(0, 120) } : {}),
      ...(draft.pageUrl  ? { pageUrl:  String(draft.pageUrl).slice(0, 500) } : {}),
      ...(draft.why      ? { why:      String(draft.why).slice(0, 300) } : {}),
      ...(SIZES.some(x => x.key === draft.size) ? { size: draft.size } : {}),
      createdAt:       serverTimestamp(),
      updatedAt:       serverTimestamp(),
    });
  });
}

// What "Add as note" puts on the panel: the client's words, and their
// answer to the follow-up question if there was one.
function noteFromLetter(letter) {
  const who = letter.fromName ? ` (${letter.fromName})` : "";
  let body = `Client wrote${who}: “${letter.message}”`;
  if (letter.followUp?.answer) body += `\n\nAsked: ${letter.followUp.question}\nThey answered: “${letter.followUp.answer}”`;
  return body.slice(0, 4000);
}

// Add the letter to an open panel as a note instead of making a new panel.
// The note id comes from the letter and draft, so it can only be added once.
function addAsNote(letter, draft, panelId, body) {
  const panelRef = doc(db, "panels", panelId);
  const noteRef  = doc(db, "panels", panelId, "notes", `${letter.id}_${draft.id}`);
  return commitDraft(letter, draft.id, current => ({ ...draft, aiTitle: current.title, state: "noted", panelId }), tx => {
    tx.set(noteRef, { body, source: "letter", date: todayISO(), letterId: letter.id, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    tx.update(panelRef, { noteCount: increment(1), updatedAt: serverTimestamp() });
  });
}

async function requestDrafts(letterId) {
  const token = await auth.currentUser?.getIdToken();
  const res = await fetch("/api/draft-panels", {
    method:  "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body:    JSON.stringify({ letterId }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `http_${res.status}`);
  return data;
}

// The page picker's value: a page-list id, "" for no page, or KEEP for a
// page that isn't on the issue's list (one the client typed).
const KEEP = "__keep";

function DraftEditor({ draft, projects, busy, onSave, onCancel }) {
  const [d, setD] = useState(draft);
  const set = (k) => (e) => setD({ ...d, [k]: e.target.value });
  const project = projects.find(p => p.id === d.projectId) || null;
  const pages   = pagesOf(project);
  const current = matchPage(project, d.pageName, d.pageUrl);
  const pageValue = current ? current.id : d.pageName ? KEEP : "";
  const pickPage = (e) => {
    const v = e.target.value;
    if (v === KEEP) return;
    const pg = pages.find(x => x.id === v);
    setD({ ...d, pageName: pg ? pg.name : null, pageUrl: pg ? pageUrlFor(project, pg.path) || null : null, pageUnsure: false });
  };
  // A new issue has its own pages, so a listed page from the old one goes.
  const pickIssue = (e) => {
    const projectId = e.target.value || null;
    const next = projects.find(p => p.id === projectId) || null;
    const keep = !d.pageName || !current || matchPage(next, d.pageName, d.pageUrl);
    setD({ ...d, projectId, ...(keep ? {} : { pageName: null, pageUrl: null }) });
  };
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <input aria-label="Panel title" value={d.title} onChange={set("title")} maxLength={80} style={input} />
      <textarea aria-label="Details" value={d.details} onChange={set("details")} maxLength={300} rows={2} style={{ ...input, resize: "vertical" }} />
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <select aria-label="Type" value={d.type} onChange={set("type")} style={{ ...input, width: "auto" }}>
          {PANEL_TYPES.map(t => <option key={t.key} value={t.key}>{t.label}</option>)}
        </select>
        <select aria-label="Urgency" value={d.urgency} onChange={set("urgency")} style={{ ...input, width: "auto" }}>
          {URGENCY.map(t => <option key={t.key} value={t.key}>{t.label}</option>)}
        </select>
        <select aria-label="Size" value={d.size || ""} onChange={e => setD({ ...d, size: e.target.value || null })} style={{ ...input, width: "auto" }}>
          <option value="">No size</option>
          {SIZES.map(t => <option key={t.key} value={t.key}>{t.label}</option>)}
        </select>
        <select aria-label="Issue" value={d.projectId || ""} onChange={pickIssue} style={{ ...input, width: "auto", minWidth: 160 }}>
          <option value="">No issue</option>
          {projects.map(p => <option key={p.id} value={p.id}>#{p.issueNo} {p.name}</option>)}
        </select>
        {(pages.length > 0 || d.pageName) && (
          <select aria-label="Page" value={pageValue} onChange={pickPage} style={{ ...input, width: "auto", minWidth: 140 }}>
            <option value="">No specific page</option>
            {pageValue === KEEP && <option value={KEEP}>{d.pageName}</option>}
            {pages.map(pg => <option key={pg.id} value={pg.id}>{pg.name}</option>)}
          </select>
        )}
      </div>
      <div style={{ display: "flex", gap: 8 }}>
        <button type="button" style={{ ...btnBrand, ...small }} disabled={busy || !d.title.trim()} onClick={() => onSave({ ...d, title: d.title.trim(), details: d.details.trim() })}><Check size={14} />Save and accept</button>
        <button type="button" disabled={busy} style={{ ...btnLine, ...small }} onClick={onCancel}>Cancel</button>
      </div>
    </div>
  );
}

// Where the work is: the page, linked to the live site when there's a URL.
export function PageLine({ draft }) {
  if (draft.pageName) {
    return (
      <div style={{ fontSize: 14, display: "flex", gap: 6, alignItems: "baseline", flexWrap: "wrap", minWidth: 0 }}>
        <span style={{ ...label, fontSize: 11, color: B.text }}>Page</span>
        {draft.pageUrl
          ? <a href={draft.pageUrl} target="_blank" rel="noopener noreferrer" style={{ color: B.accent, fontWeight: 700, overflowWrap: "anywhere", display: "inline-flex", alignItems: "center", gap: 4 }}>
              {draft.pageName}<span style={{ fontWeight: 400, color: B.textSub }}>{draft.pageUrl}</span><ExternalLink size={12} aria-hidden="true" />
            </a>
          : <strong>{draft.pageName}</strong>}
      </div>
    );
  }
  if (draft.pageUnsure) {
    return (
      <div style={{ display: "inline-flex", alignItems: "center", gap: 6, alignSelf: "flex-start", fontSize: 13, color: B.text, background: B.newsprint, border: `1.5px dashed ${B.streetlight}`, padding: "2px 8px" }}>
        <HelpCircle size={13} aria-hidden="true" />Page unclear: the letter doesn't say which page. Pick one with Edit, or ask.
      </div>
    );
  }
  return null;
}

// The note to add to an open panel, ready to edit before it saves.
function NoteEditor({ letter, title, busy, onSave, onCancel }) {
  const [body, setBody] = useState(() => noteFromLetter(letter));
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <span style={{ ...label, color: B.text }}>Note for {title}</span>
      <textarea aria-label="Note" value={body} onChange={e => setBody(e.target.value)} maxLength={4000} rows={4} style={{ ...input, resize: "vertical", lineHeight: 1.45 }} />
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button type="button" style={{ ...btnBrand, ...small }} disabled={busy || !body.trim()} onClick={() => onSave(body.trim())}><StickyNote size={14} />Save note</button>
        <button type="button" disabled={busy} style={{ ...btnLine, ...small }} onClick={onCancel}>Cancel</button>
      </div>
    </div>
  );
}

// A link-style button that opens a panel, or plain bold text without one.
function PanelLink({ id, title, onOpenPanel }) {
  if (!id || !onOpenPanel) return <strong style={{ color: B.text }}>{title}</strong>;
  return (
    <button type="button" onClick={() => onOpenPanel(id)} title="Open panel"
      style={{ background: "none", border: 0, padding: 0, cursor: "pointer", font: "inherit", fontWeight: 800, color: B.text, textDecoration: "underline", textUnderlineOffset: 3, textAlign: "left" }}>{title}</button>
  );
}

function Draft({ letter, draft, projects, panels, onOpenPanel }) {
  const [editing, setEditing] = useState(false);
  const [noting, setNoting]   = useState(false);
  const [busy, setBusy]       = useState(false);

  const run = async (what, fn) => {
    setBusy(true);
    try { await fn(); }
    catch (e) {
      console.error(`${what} failed:`, e);
      window.alert(e.code === "draft-changed" ? "This draft was already handled or replaced. The list will show the latest." : `Couldn't ${what}. Try again.`);
    }
    finally { setBusy(false); }
  };

  if (draft.state === "accepted") {
    return (
      <li style={{ display: "flex", gap: 8, alignItems: "center", color: B.textSub, fontSize: 14 }}>
        <Check size={15} color={B.accent} aria-hidden="true" />
        <span><PanelLink id={draft.panelId} title={draft.title} onOpenPanel={onOpenPanel} />{" "}added to {issueName(projects, draft.projectId)}</span>
      </li>
    );
  }
  if (draft.state === "noted") {
    const target = panels?.find(p => p.id === draft.panelId);
    return (
      <li style={{ display: "flex", gap: 8, alignItems: "center", color: B.textSub, fontSize: 14 }}>
        <StickyNote size={15} color={B.accent} aria-hidden="true" />
        <span>Added as a note to <PanelLink id={draft.panelId} title={target?.title || draft.duplicateTitle || "a panel"} onOpenPanel={onOpenPanel} /></span>
      </li>
    );
  }

  // The open panel this draft looks like. It has to still be open: a panel
  // finished or deleted since drafting doesn't get the suggestion.
  const live = draft.duplicateOf && panels ? panels.find(p => p.id === draft.duplicateOf) : null;
  const dupe = draft.duplicateOf && (panels ? live && live.status !== "done" : true)
    ? { id: draft.duplicateOf, title: live?.title || draft.duplicateTitle || "an open panel" }
    : null;

  return (
    <li style={{ background: B.white, border: `1.5px solid ${B.text}`, padding: "10px 12px", display: "flex", flexDirection: "column", gap: 8, opacity: busy ? 0.6 : 1 }}>
      {editing ? (
        <DraftEditor draft={draft} projects={projects} busy={busy} onCancel={() => setEditing(false)}
          onSave={(next) => run("accept the panel", async () => { await accept(letter, next); setEditing(false); })} />
      ) : noting && dupe ? (
        <NoteEditor letter={letter} title={dupe.title} busy={busy} onCancel={() => setNoting(false)}
          onSave={(body) => run("add the note", async () => { await addAsNote(letter, draft, dupe.id, body); setNoting(false); })} />
      ) : (
        <>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
            <span style={tag(B.newsprint, B.text, B.border)}>{labelFor(PANEL_TYPES, draft.type)}</span>
            {draft.urgency !== "normal" && (
              <span style={draft.urgency === "urgent" ? tag(B.red, B.white) : tag("transparent", B.textSub, B.border)}>{labelFor(URGENCY, draft.urgency)}</span>
            )}
            {draft.size && <span style={tag("transparent", B.text, B.text)}>{labelFor(SIZES, draft.size)}</span>}
            <span style={{ ...label, fontSize: 11 }}>{issueName(projects, draft.projectId)}</span>
          </div>
          <div style={{ fontWeight: 800, fontSize: 16 }}>{draft.title}</div>
          {draft.details && <div style={{ fontSize: 14, color: B.textSub, lineHeight: 1.45 }}>{draft.details}</div>}
          <PageLine draft={draft} />
          {draft.why && <div style={{ fontSize: 13, color: B.textSub, lineHeight: 1.45, fontStyle: "italic", overflowWrap: "anywhere" }}>Why: {draft.why}</div>}
          {dupe && (
            <div style={{ display: "flex", flexDirection: "column", gap: 8, background: B.newsprint, borderLeft: `4px solid ${B.accent}`, padding: "8px 10px" }}>
              <span style={{ fontSize: 14 }}>Looks like the same work as <PanelLink id={dupe.id} title={dupe.title} onOpenPanel={onOpenPanel} />, which is still open.</span>
              <button type="button" disabled={busy} style={{ ...btnBrand, ...small, alignSelf: "flex-start", maxWidth: "100%" }} onClick={() => setNoting(true)}>
                <StickyNote size={14} style={{ flexShrink: 0 }} />
                <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>Add as note to {dupe.title}</span>
              </button>
            </div>
          )}
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button type="button" disabled={busy} style={{ ...(dupe ? btnLine : btnBrand), ...small }} onClick={() => run("accept the panel", () => accept(letter, draft))}><Check size={14} />{dupe ? "New panel anyway" : "Accept"}</button>
            <button type="button" disabled={busy} style={{ ...btnLine, ...small }} onClick={() => setEditing(true)}><Pencil size={13} />Edit</button>
            <button type="button" disabled={busy} style={{ ...btnLine, ...small }} onClick={() => run("dismiss the draft", () => dismiss(letter, draft))}><X size={14} />Dismiss</button>
          </div>
        </>
      )}
    </li>
  );
}

// True once a pending letter has waited longer than drafting can take.
function useStalePending(letter) {
  const since = letter.ai?.status === "pending" ? (letter.ai.at ?? letter.createdAt)?.toMillis?.() : undefined;
  const [staleSince, setStaleSince] = useState(null);
  useEffect(() => {
    if (since === undefined) return;
    const timer = setTimeout(() => setStaleSince(since), Math.max(0, since + STALE_MS - Date.now()));
    return () => clearTimeout(timer);
  }, [since]);
  return since !== undefined && staleSince === since;
}

// panels: the client's panels, for the duplicate suggestion's live title
// and status.
export default function EditorsReply({ letter, projects, panels, onOpenPanel }) {
  const [asking, setAsking] = useState(false);
  const [error, setError]   = useState(null);
  const [nothingNew, setNothingNew] = useState(false);
  const stale   = useStalePending(letter);
  const ai      = letter.ai;
  const drafts  = ai?.drafts || [];
  const visible = drafts.filter(d => d.state !== "dismissed");
  const dismissed = drafts.length - visible.length;
  const pending = asking || (ai?.status === "pending" && !stale);

  const draftNow = async () => {
    setAsking(true); setError(null); setNothingNew(false);
    try {
      const { status, count } = await requestDrafts(letter.id);
      setNothingNew(status === "ready" && count === 0);
    }
    catch (e) {
      console.error("Draft panels failed:", e);
      setError(e.message === "ai_off" ? "AI drafting is off. Add ANTHROPIC_API_KEY to turn it on." : "Couldn't draft panels. Try again.");
    } finally { setAsking(false); }
  };

  let note = null;
  if (pending) note = "Drafting panels…";
  else if (error) note = error;
  else if (stale) note = "Drafting didn't finish.";
  else if (ai?.status === "failed") note = "Couldn't draft panels for this one.";
  else if (ai?.status === "off") note = "AI drafting is off.";
  else if (ai?.error === "daily_cap" && ai?.status === "ready") note = "Today's automatic drafting limit was reached, so these weren't redrafted with the client's answer. Use Draft again to do it now.";
  else if (ai?.status === "ready" && visible.length === 0) note = dismissed ? `${dismissed} dismissed.` : "Nothing to do in this one.";
  else if (nothingNew && visible.every(d => d.state !== "pending")) note = "Nothing new to add.";
  // Screenshots the AI couldn't look at (too big, or not uploaded).
  const skipped = !pending && ai?.status === "ready" ? ai.skippedImages || 0 : 0;

  const showButton = !pending && (!ai || ai.status !== "ready" || visible.every(d => d.state !== "pending"));
  const buttonText = ai?.status === "ready" ? "Draft again" : ai?.status === "failed" || stale || error ? "Try again" : "Draft panels";

  return (
    <section aria-label="Editor's reply" style={{ background: B.newsprint, borderTop: `1px solid ${B.border}`, margin: "4px -20px -16px", padding: "12px 20px 14px", display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <span style={{ ...label, color: B.text, display: "inline-flex", alignItems: "center", gap: 6 }}><Sparkles size={13} aria-hidden="true" />Editor's reply</span>
        {showButton && <button type="button" style={{ ...btnInk, ...small }} onClick={draftNow}>{buttonText}</button>}
      </div>
      {note && <div role={error ? "alert" : undefined} style={{ fontSize: 14, color: error || ai?.status === "failed" ? B.redText : B.textSub }}>{note}</div>}
      {skipped > 0 && (
        <div style={{ fontSize: 13, color: B.textSub }}>
          {skipped === 1 ? "1 screenshot wasn't" : `${skipped} screenshots weren't`} read by the AI (too big, not uploaded, or past the first 4). Check {skipped === 1 ? "it" : "them"} above.
        </div>
      )}
      {visible.length > 0 && (
        <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 8 }}>
          {visible.map(d => <Draft key={d.id} letter={letter} draft={d} projects={projects} panels={panels} onOpenPanel={onOpenPanel} />)}
        </ul>
      )}
    </section>
  );
}
