// src/PanelDrawer.jsx
// A panel opened like a ticket: a drawer from the right with its status,
// talking to the client (on hold: what you're waiting on from them; done or
// on hold: an AI message draft to copy), editable details (title,
// description, type, urgency, size, hours, issue, page), the
// letter it came from with its attachments, and a dated notes log. Notes are for what happens off the app:
// a client emails, texts or calls with an update and it goes on the panel,
// tagged with where it came from.
//
// Notes live in panels/{panelId}/notes. The panel keeps a noteCount so the
// board can show it without opening every log.

import { useEffect, useId, useRef, useState } from "react";
import { collection, doc, getDocs, increment, serverTimestamp, updateDoc, writeBatch } from "firebase/firestore";
import { X, Mail, Trash2, Pencil, Check, Eye, EyeOff } from "lucide-react";
import { db } from "./firebase";
import { B, FONT } from "./theme";
import { label, input, btnInk, btnLine, btnBrand } from "./ui";
import { useNotes } from "./data";
import { useLeaveGuard } from "./route";
import { timeAgo } from "./time";
import { PANEL_TYPES, PANEL_STATUS, URGENCY, SIZES, NOTE_SOURCES, CLIENT_STATUS, labelFor, issueLabel, todayISO, formatDay, shownToClient, pagesOf, pageUrlFor, matchPage, parseHours, formatHours, MAX_HOURS } from "./catalog";
import Attachments from "./Attachments";
import { PageLine } from "./EditorsReply";
import { WaitingOnClient, MessageDraft } from "./TalkToClient";

const small = { minHeight: 36, padding: "0 12px", fontSize: 12 };

function tag(bg, fg, border = bg) {
  return { fontFamily: FONT.lettering, fontWeight: 700, fontSize: 11, letterSpacing: "0.06em", textTransform: "uppercase",
    padding: "2px 7px", background: bg, color: fg, border: `1.5px solid ${border}`, borderRadius: 2, whiteSpace: "nowrap" };
}

async function tryWrite(what, fn) {
  try { await fn(); return true; }
  catch (e) {
    console.error(`${what} failed:`, e);
    window.alert(`Couldn't ${what}. Try again.`);
    return false;
  }
}

const editable = (p) => ({ title: p.title || "", details: p.details || "", type: p.type, urgency: p.urgency, size: p.size || "", hours: typeof p.hours === "number" ? String(p.hours) : "", projectId: p.projectId || "", pageName: p.pageName || "", pageUrl: p.pageUrl || "" });

// The page picker's value: a page-list id, "" for no page, or KEEP for a
// page that isn't on the issue's list.
const KEEP = "__keep";

// ── Status: one tap, saved right away ─────────────────────────
function StatusPicker({ panel }) {
  const setStatus = (status) => status !== panel.status && tryWrite("change the status", () =>
    // doneAt is the "Finished" date on the client's page. updatedAt can't be:
    // notes and edits bump it long after the work is done.
    // statusAt: when it got this status ("on hold since…" on the pull list).
    // Leaving "Blocked" stops waiting on the client (the ask text is kept
    // for next time).
    updateDoc(doc(db, "panels", panel.id), {
      status, statusAt: serverTimestamp(), doneAt: status === "done" ? serverTimestamp() : null, updatedAt: serverTimestamp(),
      ...(status !== "blocked" && panel.waitingSince ? { waitingSince: null, nudgedAt: null } : {}),
    }));
  return (
    <div role="radiogroup" aria-label="Status" style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", border: `2px solid ${B.text}`, borderRadius: 3 }}>
      {PANEL_STATUS.map((s, i) => {
        const on = panel.status === s.key;
        const bg = on ? (s.key === "blocked" ? B.red : s.key === "done" ? B.accent : B.text) : B.white;
        return (
          <button key={s.key} type="button" role="radio" aria-checked={on} onClick={() => setStatus(s.key)}
            style={{ minHeight: 40, border: 0, borderLeft: i ? `2px solid ${B.text}` : 0, background: bg, color: on ? B.white : B.text, cursor: "pointer",
              fontFamily: FONT.lettering, fontWeight: 700, fontSize: 13, letterSpacing: "0.06em", textTransform: "uppercase", padding: "0 4px" }}>{s.label}</button>
        );
      })}
    </div>
  );
}

// ── Show to client ────────────────────────────────────────────
// Whether this panel's title and status appear on the client's page.
// Notes and the description never do.
function ClientVisibility({ panel, client }) {
  const on = shownToClient(panel);
  const flip = () => tryWrite(on ? "hide the panel from the client" : "show the panel to the client", () =>
    updateDoc(doc(db, "panels", panel.id), { visibleToClient: !on, visibilitySetAt: serverTimestamp(), updatedAt: serverTimestamp() }));
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12, background: on ? B.accentLight : B.white, border: `1.5px solid ${on ? B.accent : B.border}`, padding: "10px 12px" }}>
      {on ? <Eye size={18} color={B.accent} aria-hidden="true" /> : <EyeOff size={18} color={B.textSub} aria-hidden="true" />}
      <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 2 }}>
        <span style={{ fontWeight: 700, fontSize: 14 }}>{on ? `${client.name} sees this` : `Hidden from ${client.name}`}</span>
        <span style={{ fontSize: 13, color: B.textSub, lineHeight: 1.4 }}>
          {on ? <>Their page shows the title and “{CLIENT_STATUS[panel.status] || CLIENT_STATUS.todo}”. Never the notes or description.</> : "Only you can see it. Turn it on to add it to their status list."}
        </span>
      </div>
      <button type="button" role="switch" aria-checked={on} aria-label="Show to client" onClick={flip}
        style={{ position: "relative", width: 52, height: 30, flexShrink: 0, borderRadius: 15, border: `2px solid ${B.text}`, background: on ? B.accent : B.white, cursor: "pointer", padding: 0 }}>
        <span aria-hidden="true" style={{ position: "absolute", top: 3, left: on ? 25 : 3, width: 20, height: 20, borderRadius: "50%", background: on ? B.white : B.text, transition: "left 0.15s ease" }} />
      </button>
    </div>
  );
}

// ── Notes log ─────────────────────────────────────────────────
function SourcePicker({ value, onChange }) {
  return (
    <div role="radiogroup" aria-label="Source" style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
      {NOTE_SOURCES.map(s => (
        <button key={s.key} type="button" role="radio" aria-checked={value === s.key} onClick={() => onChange(s.key)}
          style={{ minHeight: 34, padding: "0 10px", borderRadius: 2, cursor: "pointer", border: `1.5px solid ${value === s.key ? B.text : B.border}`,
            background: value === s.key ? B.text : B.white, color: value === s.key ? B.white : B.text,
            fontFamily: FONT.lettering, fontWeight: 700, fontSize: 12, letterSpacing: "0.06em", textTransform: "uppercase" }}>{s.label}</button>
      ))}
    </div>
  );
}

function NoteForm({ initial, busy, submitLabel, onSubmit, onCancel, onDirty }) {
  const [source, setSource] = useState(initial.source);
  const [date, setDate]     = useState(initial.date);
  const [body, setBody]     = useState(initial.body);
  const ok = body.trim() && /^\d{4}-\d{2}-\d{2}$/.test(date);
  // Tell the drawer about typed-but-unsaved text, so closing it asks first.
  const typed = body.trim() !== (initial.body || "").trim();
  useEffect(() => { onDirty?.(typed); }, [typed, onDirty]);
  useEffect(() => () => onDirty?.(false), [onDirty]);
  const submit = async (e) => {
    e.preventDefault();
    if (!ok) return;
    const saved = await onSubmit({ source, date, body: body.trim().slice(0, 4000) });
    if (saved && !onCancel) { setBody(""); setDate(todayISO()); }
  };
  return (
    <form onSubmit={submit} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <SourcePicker value={source} onChange={setSource} />
      <textarea aria-label="Note" value={body} onChange={e => setBody(e.target.value)} rows={3} maxLength={4000}
        placeholder="Paste the client's email or text, or jot down what was said on the call."
        style={{ ...input, resize: "vertical", lineHeight: 1.5 }} />
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        <label style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <span style={label}>Date</span>
          <input type="date" value={date} max={todayISO()} onChange={e => setDate(e.target.value)} style={{ ...input, width: "auto", minHeight: 36, padding: "4px 8px", fontSize: 14 }} />
        </label>
        <span style={{ flex: 1 }} />
        {onCancel && <button type="button" style={{ ...btnLine, ...small }} disabled={busy} onClick={onCancel}>Cancel</button>}
        <button type="submit" style={{ ...btnInk, ...small }} disabled={busy || !ok}>{busy ? "Saving…" : submitLabel}</button>
      </div>
    </form>
  );
}

function Note({ panel, note, onDirty }) {
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);

  const save = async (fields) => {
    setBusy(true);
    const ok = await tryWrite("save the note", () =>
      updateDoc(doc(db, "panels", panel.id, "notes", note.id), { ...fields, updatedAt: serverTimestamp() }));
    setBusy(false);
    if (ok) setEditing(false);
    return ok;
  };
  const remove = () => {
    if (!window.confirm("Delete this note?")) return;
    const batch = writeBatch(db);
    batch.delete(doc(db, "panels", panel.id, "notes", note.id));
    batch.update(doc(db, "panels", panel.id), { noteCount: increment(-1), updatedAt: serverTimestamp() });
    tryWrite("delete the note", () => batch.commit());
  };

  return (
    <li style={{ background: B.white, border: `1px solid ${B.border}`, padding: "10px 12px", display: "flex", flexDirection: "column", gap: 6 }}>
      {editing ? (
        <NoteForm initial={note} busy={busy} submitLabel="Save" onSubmit={save} onCancel={() => setEditing(false)} onDirty={onDirty} />
      ) : (
        <>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <span style={tag(note.source === "note" ? B.newsprint : B.text, note.source === "note" ? B.text : B.white, note.source === "note" ? B.border : B.text)}>{labelFor(NOTE_SOURCES, note.source)}</span>
            <span style={{ ...label, color: B.text }}>{formatDay(note.date)}</span>
            <span style={{ flex: 1 }} />
            <button type="button" onClick={() => setEditing(true)} aria-label="Edit note" title="Edit"
              style={{ minWidth: 32, minHeight: 32, border: 0, background: "none", cursor: "pointer", color: B.textSub, display: "inline-flex", alignItems: "center", justifyContent: "center" }}><Pencil size={14} /></button>
            <button type="button" onClick={remove} aria-label="Delete note" title="Delete"
              style={{ minWidth: 32, minHeight: 32, border: 0, background: "none", cursor: "pointer", color: B.textSub, display: "inline-flex", alignItems: "center", justifyContent: "center" }}><Trash2 size={14} /></button>
          </div>
          <p style={{ margin: 0, fontSize: 15, lineHeight: 1.5, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{note.body}</p>
        </>
      )}
    </li>
  );
}

function NotesLog({ panel, onDirty }) {
  const { rows, error } = useNotes(panel.id);
  const [busy, setBusy] = useState(false);

  const add = async ({ source, date, body }) => {
    setBusy(true);
    const batch = writeBatch(db);
    batch.set(doc(collection(db, "panels", panel.id, "notes")), { source, date, body, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    batch.update(doc(db, "panels", panel.id), { noteCount: increment(1), updatedAt: serverTimestamp() });
    const ok = await tryWrite("add the note", () => batch.commit());
    setBusy(false);
    return ok;
  };

  return (
    <section aria-label="Notes" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <span style={{ ...label, color: B.text, fontSize: 14 }}>Notes · Activity log</span>
      <div style={{ background: B.newsprint, border: `1px solid ${B.border}`, padding: 12 }}>
        <NoteForm initial={{ source: "email", date: todayISO(), body: "" }} busy={busy} submitLabel="Add note" onSubmit={add} onDirty={onDirty("new")} />
      </div>
      {error && <div role="alert" style={{ fontSize: 14, color: B.redText }}>Couldn't load notes. Close and reopen the panel to try again.</div>}
      {rows === null && !error && <div style={label}>Loading notes…</div>}
      {rows?.length === 0 && <div style={{ fontSize: 14, color: B.textSub }}>No notes yet. When the client emails, texts or calls about this, log it here so it's all in one place.</div>}
      {rows?.length > 0 && (
        <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 8 }}>
          {rows.map(n => <Note key={n.id} panel={panel} note={n} onDirty={onDirty(n.id)} />)}
        </ul>
      )}
    </section>
  );
}

// ── The drawer ────────────────────────────────────────────────
// panel: the open panel (already checked to be this client's).
// letters: this client's letters, to show the one the panel came from.
// The parent remounts this per panel (key), so the form starts fresh.
export default function PanelDrawer({ panel, client, ink, projects, letters, onClose, onOpenLetter }) {
  const [form, setForm]     = useState(() => editable(panel));
  const [saving, setSaving] = useState(false);
  const titleId  = useId();
  const closeBtn = useRef(null);

  const base  = editable(panel);
  const dirty = Object.keys(base).some(k => (k === "title" || k === "details" || k === "hours" ? form[k].trim() : form[k]) !== base[k]);
  const hours = parseHours(form.hours);
  const badHours = Number.isNaN(hours);
  const set   = (k) => (e) => setForm(f => ({ ...f, [k]: e.target.value }));

  const formProject = projects.find(p => p.id === form.projectId) || null;
  const pages       = pagesOf(formProject);
  const pageMatch   = matchPage(formProject, form.pageName, form.pageUrl);
  const pageValue   = pageMatch ? pageMatch.id : form.pageName ? KEEP : "";
  const pickPage = (e) => {
    const v = e.target.value;
    if (v === KEEP) return;
    const pg = pages.find(x => x.id === v);
    setForm(f => ({ ...f, pageName: pg ? pg.name : "", pageUrl: pg ? pageUrlFor(formProject, pg.path) : "" }));
  };
  // Moving to another issue drops a page from the old issue's list.
  const pickIssue = (e) => {
    const projectId = e.target.value;
    const next = projects.find(p => p.id === projectId) || null;
    const keep = !form.pageName || !pageMatch || matchPage(next, form.pageName, form.pageUrl);
    setForm(f => ({ ...f, projectId, ...(keep ? {} : { pageName: "", pageUrl: "" }) }));
  };

  // Notes being typed (the Add note box, or one being edited), by form.
  // A ref, not state: it only matters at the moment of closing.
  const typing = useRef(new Set());
  const reporters = useRef({});
  const onNoteDirty = (id) => (reporters.current[id] ||= (on) => { if (on) typing.current.add(id); else typing.current.delete(id); });

  // Ask before throwing away unsaved edits or notes. Kept in refs so the
  // Escape and Back-button listeners always see the latest answer.
  const unsaved = useRef(() => false);
  useEffect(() => { unsaved.current = () => dirty || typing.current.size > 0; });
  const okToLeave = () => !unsaved.current() || window.confirm("Close this panel? Your unsaved changes or note will be lost.");
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = () => { if (okToLeave()) onClose(); };
  });
  useLeaveGuard((next) => next.panel === panel.id || okToLeave());
  const requestClose = () => closeRef.current();

  // Focus the drawer on open and give focus back on close; Escape closes.
  useEffect(() => {
    const before = document.activeElement;
    closeBtn.current?.focus();
    const onKey = (e) => { if (e.key === "Escape" && !e.defaultPrevented) closeRef.current(); };
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      if (before instanceof HTMLElement && before.isConnected) before.focus();
    };
  }, []);

  const save = async (e) => {
    e?.preventDefault();
    if (!form.title.trim() || badHours) return;
    setSaving(true);
    await tryWrite("save the panel", () => updateDoc(doc(db, "panels", panel.id), {
      title:     form.title.trim().slice(0, 120),
      details:   form.details.trim().slice(0, 2000),
      type:      form.type,
      urgency:   form.urgency,
      size:      form.size || null,
      hours,
      projectId: form.projectId || null,
      pageName:  form.pageName ? form.pageName.slice(0, 120) : null,
      pageUrl:   form.pageUrl ? form.pageUrl.slice(0, 500) : null,
      updatedAt: serverTimestamp(),
    }));
    setSaving(false);
  };

  const remove = () => {
    if (!window.confirm(`Delete "${panel.title}" and its notes? This can't be undone.`)) return;
    tryWrite("delete the panel", async () => {
      // Notes first, in the same batch, so none are left behind.
      const notes = await getDocs(collection(db, "panels", panel.id, "notes"));
      const batch = writeBatch(db);
      notes.forEach(n => batch.delete(n.ref));
      batch.delete(doc(db, "panels", panel.id));
      await batch.commit();
      onClose();
    });
  };

  const letter = panel.sourceLetterId ? letters.find(l => l.id === panel.sourceLetterId) : null;

  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 50, display: "flex", justifyContent: "flex-end" }}>
      <div aria-hidden="true" onClick={requestClose} style={{ position: "absolute", inset: 0, background: "rgba(21,19,15,0.4)" }} />
      <aside role="dialog" aria-modal="true" aria-labelledby={titleId} className="pl-drawer"
        style={{ position: "relative", width: "min(580px, 100vw)", height: "100%", overflowY: "auto", background: B.offWhite, borderLeft: `3px solid ${B.text}`,
          boxShadow: "-8px 0 0 rgba(0,0,0,0.12)", display: "flex", flexDirection: "column", fontFamily: FONT.body, color: B.text }}>

        <header style={{ position: "sticky", top: 0, zIndex: 2, background: ink.light, borderTop: `8px solid ${ink.hex}`, borderBottom: `2px solid ${B.text}`, padding: "12px 20px", display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 2 }}>
            <span style={{ ...label, color: B.text }}>{client.name} · {issueLabel(projects, panel.projectId)}</span>
            <h2 id={titleId} style={{ margin: 0, fontFamily: FONT.display, fontWeight: 400, fontSize: 18, lineHeight: 1.2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{panel.title}</h2>
          </div>
          <button ref={closeBtn} type="button" onClick={requestClose} aria-label="Close panel"
            style={{ minWidth: 44, minHeight: 44, border: `2px solid ${B.text}`, borderRadius: 3, background: B.white, cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center", color: B.text }}>
            <X size={18} />
          </button>
        </header>

        <div style={{ padding: "18px 20px 32px", display: "flex", flexDirection: "column", gap: 22 }}>
          <StatusPicker panel={panel} />
          {panel.status === "blocked" && <WaitingOnClient panel={panel} client={client} onDirty={onNoteDirty("waiting")} />}
          {(panel.status === "done" || panel.status === "blocked") && <MessageDraft key={panel.status} panel={panel} client={client} />}
          <ClientVisibility panel={panel} client={client} />

          <form onSubmit={save} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <span style={label}>Title</span>
              <input value={form.title} onChange={set("title")} maxLength={120} style={{ ...input, fontWeight: 700, fontSize: 17 }} />
            </label>
            <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <span style={label}>Description</span>
              <textarea value={form.details} onChange={set("details")} maxLength={2000} rows={4} style={{ ...input, resize: "vertical", lineHeight: 1.5 }} />
            </label>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 8 }}>
              <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <span style={label}>Issue</span>
                <select value={form.projectId} onChange={pickIssue} style={input}>
                  <option value="">No issue</option>
                  {projects.map(p => <option key={p.id} value={p.id}>#{p.issueNo} {p.name}</option>)}
                </select>
              </label>
              <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <span style={label}>Type</span>
                <select value={form.type} onChange={set("type")} style={input}>
                  {PANEL_TYPES.map(t => <option key={t.key} value={t.key}>{t.label}</option>)}
                </select>
              </label>
              <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <span style={label}>Urgency</span>
                <select value={form.urgency} onChange={set("urgency")} style={input}>
                  {URGENCY.map(t => <option key={t.key} value={t.key}>{t.label}</option>)}
                </select>
              </label>
              <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <span style={label}>Size</span>
                <select value={form.size} onChange={set("size")} style={input}>
                  <option value="">Not sized</option>
                  {SIZES.map(t => <option key={t.key} value={t.key}>{t.label}</option>)}
                </select>
              </label>
              <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <span style={label}>Hours · only you see</span>
                {/* step "any": the browser would otherwise block saving 2.3; it's rounded to the quarter hour below. */}
                <input type="number" inputMode="decimal" min={0} max={MAX_HOURS} step="any" value={form.hours} onChange={set("hours")}
                  placeholder="Not logged" aria-invalid={badHours} style={{ ...input, borderColor: badHours ? B.red : B.border }} />
                {typeof hours === "number" && hours !== Number(form.hours) && <span style={{ fontSize: 12, color: B.textSub }}>Saves as {formatHours(hours)}</span>}
              </label>
              {(pages.length > 0 || form.pageName) && (
                <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <span style={label}>Page</span>
                  <select value={pageValue} onChange={pickPage} style={input}>
                    <option value="">No specific page</option>
                    {pageValue === KEEP && <option value={KEEP}>{form.pageName}</option>}
                    {pages.map(pg => <option key={pg.id} value={pg.id}>{pg.name}</option>)}
                  </select>
                </label>
              )}
            </div>
            {(panel.pageName || panel.why) && (
              <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                <PageLine draft={panel} />
                {panel.why && <div style={{ fontSize: 13, color: B.textSub, lineHeight: 1.45, fontStyle: "italic", overflowWrap: "anywhere" }}>Why: {panel.why}</div>}
              </div>
            )}
            {badHours && <div role="alert" style={{ fontSize: 13, color: B.redText }}>Hours must be a number from 0 to {MAX_HOURS}, like 1.5.</div>}
            {dirty && (
              <div style={{ display: "flex", gap: 8, alignItems: "center", background: B.white, border: `2px solid ${B.text}`, padding: 10, position: "sticky", bottom: 12, boxShadow: `4px 4px 0 ${B.text}` }}>
                <span style={{ flex: 1, fontSize: 14 }}>Unsaved changes</span>
                <button type="button" style={{ ...btnLine, ...small }} disabled={saving} onClick={() => setForm(base)}>Discard</button>
                <button type="submit" style={{ ...btnBrand, ...small }} disabled={saving || !form.title.trim() || badHours}><Check size={14} />{saving ? "Saving…" : "Save changes"}</button>
              </div>
            )}
          </form>

          <section aria-label="Where it came from" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <span style={{ ...label, color: B.text, fontSize: 14 }}>From</span>
            {letter ? (
              <div style={{ background: B.white, border: `1px solid ${B.border}`, borderLeft: `6px solid ${ink.hex}`, padding: "10px 12px", display: "flex", flexDirection: "column", gap: 6 }}>
                <span style={label}><Mail size={12} aria-hidden="true" style={{ verticalAlign: "-1px", marginRight: 4 }} />Letter · {letter.projectName || "General update"}{letter.pageName ? ` · Page: ${letter.pageName}` : ""} · {timeAgo(letter.createdAt)}</span>
                <p style={{ margin: 0, fontSize: 14, lineHeight: 1.5, display: "-webkit-box", WebkitLineClamp: 3, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
                  “{letter.message}”{letter.fromName ? <span style={{ color: B.textSub }}> — {letter.fromName}</span> : null}
                </p>
                <Attachments files={letter.attachments} size={72} />
                <div><button type="button" style={{ ...btnLine, ...small }} onClick={() => { if (okToLeave()) onOpenLetter(letter.id); }}>Open in Letters →</button></div>
              </div>
            ) : (
              <span style={{ fontSize: 14, color: B.textSub }}>
                {panel.sourceLetterId ? "A letter that's no longer here." : "Added by you."} Created {timeAgo(panel.createdAt) || "just now"}.
              </span>
            )}
          </section>

          <NotesLog panel={panel} onDirty={onNoteDirty} />

          <div style={{ borderTop: `1px solid ${B.border}`, paddingTop: 14, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <span style={{ ...label, fontSize: 11 }}>Updated {timeAgo(panel.updatedAt) || "just now"}</span>
            <button type="button" style={{ ...btnLine, ...small, color: B.redText }} onClick={remove}><Trash2 size={14} />Delete panel</button>
          </div>
        </div>
      </aside>
    </div>
  );
}
