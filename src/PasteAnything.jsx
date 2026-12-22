// src/PasteAnything.jsx
// "Paste anything" (header button, or N): paste an email, a text or call
// notes, pick the client, and the AI suggests either a note on one of their
// open panels or a new panel. Nothing saves until "Save": the suggestion
// fills in the form, and every field can be changed or switched.
//
// A note is the pasted text as-is. A new panel gets the AI's title and
// details, and keeps the pasted text as its first note (unless unticked).
// If the AI can't help, "Fill it in myself" opens the same form empty.

import { useEffect, useId, useRef, useState } from "react";
import { addDoc, collection, doc, increment, serverTimestamp, writeBatch } from "firebase/firestore";
import { X, Sparkles, StickyNote, Plus, ArrowLeft } from "lucide-react";
import { db } from "./firebase";
import { B, FONT } from "./theme";
import { label, input, btnInk, btnLine, btnBrand } from "./ui";
import { PANEL_TYPES, URGENCY, SIZES, NOTE_SOURCES, todayISO, pagesOf, pageUrlFor, matchPage } from "./catalog";
import { assist, usePanels } from "./data";

const MAX_PASTE = 4000;
const SOURCES = NOTE_SOURCES.filter(s => s.key !== "letter");
const ERRORS = {
  ai_off:        "AI is off. You can still fill it in yourself.",
  ai_failed:     "The AI couldn't make sense of that. Try again, or fill it in yourself.",
  rate_limited:  "That's a lot in a minute. Try again shortly, or fill it in yourself.",
  text_too_long: `That's over ${MAX_PASTE} characters. Trim it to the part that matters.`,
  not_found:     "That client isn't there anymore.",
};

const blankPanel = (projectId) => ({ title: "", details: "", type: "change", urgency: "normal", size: "", projectId: projectId || "", pageName: "", pageUrl: "", why: "" });
const KEEP = "__keep";

function Field({ text, children, grow }) {
  return (
    <label style={{ display: "flex", flexDirection: "column", gap: 6, flex: grow ? "1 1 160px" : "0 1 auto", minWidth: 0 }}>
      <span style={label}>{text}</span>
      {children}
    </label>
  );
}

// clients, projects: everyone's (live). defaultClientId: the open box, if any.
// onSaved(clientId, panelId): open the panel that was saved to.
export default function PasteAnything({ clients, projects, defaultClientId, onClose, onSaved }) {
  const titleId = useId();
  const active  = (clients || []).filter(c => c.active !== false);
  const [clientId, setClientId] = useState(active.some(c => c.id === defaultClientId) ? defaultClientId : "");
  const [text, setText]     = useState("");
  const [step, setStep]     = useState("write"); // write | thinking | review | saving
  const [error, setError]   = useState("");
  const [why, setWhy]       = useState("");
  const [kind, setKind]     = useState("note");
  const [note, setNote]     = useState({ panelId: "", source: "email", date: todayISO(), body: "" });
  const [panel, setPanel]   = useState(blankPanel(""));
  const [keepPaste, setKeepPaste] = useState(true);

  const { rows } = usePanels(clientId || null);
  const open = (rows || []).filter(p => p.status !== "done");
  const mine = (projects || []).filter(p => p.clientId === clientId).sort((a, b) => (a.issueNo || 0) - (b.issueNo || 0));

  // Escape closes (asking first if something was pasted); focus goes back
  // to whatever opened it.
  const textRef = useRef(null);
  useEffect(() => {
    const before = document.activeElement;
    textRef.current?.focus();
    return () => before?.focus?.();
  }, []);
  const close = () => {
    if (step === "saving") return;
    if (text.trim() && !window.confirm("Close without saving?")) return;
    onClose();
  };
  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") { e.preventDefault(); close(); } };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });

  // Fill the form from scratch, or from the AI's suggestion.
  const review = (s) => {
    const pasted = text.trim();
    setNote({ panelId: s?.panelId || open[0]?.id || "", source: s?.source || "email", date: todayISO(), body: pasted });
    const d = s?.draft;
    setPanel(d ? {
      title: d.title || "", details: d.details || "", type: d.type || "change", urgency: d.urgency || "normal", size: d.size || "",
      projectId: d.projectId || "", pageName: d.pageName || "", pageUrl: d.pageUrl || "", why: d.why || "",
    } : blankPanel(mine.length === 1 ? mine[0].id : ""));
    setKind(s ? s.kind : open.length ? "note" : "panel");
    setWhy(s?.why || "");
    setStep("review");
  };

  const suggest = async () => {
    if (!clientId || !text.trim()) return;
    setStep("thinking"); setError("");
    try {
      const { suggestion } = await assist({ action: "paste", clientId, text: text.trim() });
      review(suggestion);
    } catch (e) {
      setError(ERRORS[e.message] || "Couldn't get a suggestion. Try again, or fill it in yourself.");
      setStep("write");
    }
  };

  const save = async () => {
    setStep("saving"); setError("");
    try {
      if (kind === "note") {
        const batch = writeBatch(db);
        batch.set(doc(collection(db, "panels", note.panelId, "notes")), { source: note.source, date: note.date, body: note.body.trim().slice(0, 4000), createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
        batch.update(doc(db, "panels", note.panelId), { noteCount: increment(1), updatedAt: serverTimestamp() });
        await batch.commit();
        onSaved(clientId, note.panelId);
        return;
      }
      const ref = await addDoc(collection(db, "panels"), {
        clientId,
        projectId:       panel.projectId || null,
        title:           panel.title.trim().slice(0, 120),
        details:         panel.details.trim().slice(0, 2000),
        type:            panel.type,
        urgency:         panel.urgency,
        status:          "todo",
        statusAt:        serverTimestamp(),
        visibleToClient: false,
        sourceLetterId:  null,
        noteCount:       0,
        ...(panel.size     ? { size: panel.size } : {}),
        ...(panel.pageName ? { pageName: panel.pageName.slice(0, 120), pageUrl: panel.pageUrl ? panel.pageUrl.slice(0, 500) : null } : {}),
        ...(panel.why      ? { why: panel.why.slice(0, 300) } : {}),
        createdAt:       serverTimestamp(),
        updatedAt:       serverTimestamp(),
      });
      // The pasted text as the panel's first note. Its own write: rules check
      // that the panel exists before a note can go on it.
      if (keepPaste && text.trim()) {
        try {
          const batch = writeBatch(db);
          batch.set(doc(collection(db, "panels", ref.id, "notes")), { source: note.source, date: note.date, body: text.trim().slice(0, 4000), createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
          batch.update(ref, { noteCount: increment(1), updatedAt: serverTimestamp() });
          await batch.commit();
        } catch (err) {
          console.error("Paste: note on the new panel failed:", err);
          window.alert("The panel was added, but the pasted text couldn't be saved as a note. Add it from the panel.");
        }
      }
      onSaved(clientId, ref.id);
    } catch (err) {
      console.error("Paste: save failed:", err);
      setError("Couldn't save it. Try again.");
      setStep("review");
    }
  };

  const project = mine.find(p => p.id === panel.projectId) || null;
  const pages   = pagesOf(project);
  const current = matchPage(project, panel.pageName, panel.pageUrl);
  const pageValue = current ? current.id : panel.pageName ? KEEP : "";
  const pickPage = (e) => {
    const v = e.target.value;
    if (v === KEEP) return;
    const pg = pages.find(x => x.id === v);
    setPanel({ ...panel, pageName: pg ? pg.name : "", pageUrl: pg ? pageUrlFor(project, pg.path) || "" : "" });
  };
  const pickIssue = (e) => {
    const next = mine.find(p => p.id === e.target.value) || null;
    const keep = !panel.pageName || !current || matchPage(next, panel.pageName, panel.pageUrl);
    setPanel({ ...panel, projectId: e.target.value, ...(keep ? {} : { pageName: "", pageUrl: "" }) });
  };
  const setP = (k) => (e) => setPanel({ ...panel, [k]: e.target.value });
  const setN = (k) => (e) => setNote({ ...note, [k]: e.target.value });

  const busy = step === "thinking" || step === "saving";
  const canSave = kind === "note"
    ? !!note.panelId && open.some(p => p.id === note.panelId) && !!note.body.trim() && /^\d{4}-\d{2}-\d{2}$/.test(note.date)
    : !!panel.title.trim();
  const segment = (on) => ({ ...btnLine, minHeight: 40, flex: "1 1 0", border: `2px solid ${B.text}`, background: on ? B.text : B.white, color: on ? B.white : B.text });

  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 60, display: "flex", justifyContent: "center", alignItems: "flex-start", padding: "6vh 12px", overflowY: "auto" }}>
      <div aria-hidden="true" onClick={close} style={{ position: "fixed", inset: 0, background: "rgba(21,19,15,0.45)" }} />
      <section role="dialog" aria-modal="true" aria-labelledby={titleId}
        style={{ position: "relative", width: "min(640px, 100%)", background: B.offWhite, color: B.text, fontFamily: FONT.body, border: `3px solid ${B.text}`, boxShadow: `8px 8px 0 rgba(0,0,0,0.25)` }}>
        <header style={{ display: "flex", alignItems: "center", gap: 10, padding: "12px 16px", borderBottom: `2px solid ${B.text}`, background: B.white }}>
          <h2 id={titleId} style={{ margin: 0, flex: 1, fontFamily: FONT.display, fontWeight: 400, fontSize: 22 }}>Paste anything</h2>
          <button type="button" onClick={close} aria-label="Close"
            style={{ minWidth: 44, minHeight: 44, border: `2px solid ${B.text}`, borderRadius: 3, background: B.white, cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center", color: B.text }}><X size={18} /></button>
        </header>

        <div style={{ padding: 16, display: "flex", flexDirection: "column", gap: 14 }}>
          {step === "write" || step === "thinking" ? (
            <>
              <p style={{ margin: 0, fontSize: 14, color: B.textSub, lineHeight: 1.5 }}>An email, a text, notes from a call. The AI suggests where it goes; you check it before anything saves.</p>
              <Field text="Client">
                <select value={clientId} onChange={e => setClientId(e.target.value)} disabled={busy} style={input}>
                  <option value="">Pick a client</option>
                  {active.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </Field>
              <Field text="Pasted text">
                <textarea ref={textRef} value={text} onChange={e => setText(e.target.value)} rows={9} maxLength={MAX_PASTE} disabled={busy}
                  placeholder="Paste it here" style={{ ...input, resize: "vertical", lineHeight: 1.5 }} />
              </Field>
              <span style={{ fontSize: 12, color: B.textSub, alignSelf: "flex-end" }}>{text.length} / {MAX_PASTE}</span>
              {error && <div role="alert" style={{ fontSize: 14, color: B.redText }}>{error}</div>}
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button type="button" style={{ ...btnBrand, opacity: busy ? 0.7 : 1 }} disabled={busy || !clientId || !text.trim()} onClick={suggest}>
                  <Sparkles size={15} aria-hidden="true" />{step === "thinking" ? "Reading it…" : "Suggest"}
                </button>
                <button type="button" style={btnLine} disabled={busy || !clientId || !text.trim()} onClick={() => review(null)}>Fill it in myself</button>
              </div>
            </>
          ) : (
            <>
              {why && <div style={{ fontSize: 14, color: B.textSub, fontStyle: "italic", lineHeight: 1.45, overflowWrap: "anywhere" }}><Sparkles size={13} aria-hidden="true" style={{ verticalAlign: "-2px", marginRight: 4 }} />{why}</div>}
              <div role="radiogroup" aria-label="Save as" style={{ display: "flex", gap: 0 }}>
                <button type="button" role="radio" aria-checked={kind === "note"} disabled={busy || !open.length} style={{ ...segment(kind === "note"), opacity: open.length ? 1 : 0.5 }} onClick={() => setKind("note")}>
                  <StickyNote size={14} aria-hidden="true" />Note on a panel
                </button>
                <button type="button" role="radio" aria-checked={kind === "panel"} disabled={busy} style={{ ...segment(kind === "panel"), borderLeft: 0 }} onClick={() => setKind("panel")}>
                  <Plus size={14} aria-hidden="true" />New panel
                </button>
              </div>
              {!open.length && <span style={{ fontSize: 13, color: B.textSub }}>No open panels for this client, so it can only be a new panel.</span>}

              {kind === "note" ? (
                <>
                  <Field text="Panel">
                    <select value={note.panelId} onChange={setN("panelId")} disabled={busy} style={input}>
                      {!open.some(p => p.id === note.panelId) && <option value="">Pick a panel</option>}
                      {open.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}
                    </select>
                  </Field>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <Field text="Source" grow>
                      <select value={note.source} onChange={setN("source")} disabled={busy} style={input}>
                        {SOURCES.map(s => <option key={s.key} value={s.key}>{s.label}</option>)}
                      </select>
                    </Field>
                    <Field text="Date" grow>
                      <input type="date" value={note.date} onChange={setN("date")} disabled={busy} style={input} />
                    </Field>
                  </div>
                  <Field text="Note">
                    <textarea value={note.body} onChange={setN("body")} rows={7} maxLength={4000} disabled={busy} style={{ ...input, resize: "vertical", lineHeight: 1.5 }} />
                  </Field>
                </>
              ) : (
                <>
                  <Field text="Title">
                    <input value={panel.title} onChange={setP("title")} maxLength={120} disabled={busy} style={{ ...input, fontWeight: 700 }} />
                  </Field>
                  <Field text="Description">
                    <textarea value={panel.details} onChange={setP("details")} rows={3} maxLength={2000} disabled={busy} style={{ ...input, resize: "vertical", lineHeight: 1.5 }} />
                  </Field>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))", gap: 8 }}>
                    <Field text="Issue">
                      <select value={panel.projectId} onChange={pickIssue} disabled={busy} style={input}>
                        <option value="">No issue</option>
                        {mine.map(p => <option key={p.id} value={p.id}>#{p.issueNo} {p.name}</option>)}
                      </select>
                    </Field>
                    <Field text="Type">
                      <select value={panel.type} onChange={setP("type")} disabled={busy} style={input}>
                        {PANEL_TYPES.map(t => <option key={t.key} value={t.key}>{t.label}</option>)}
                      </select>
                    </Field>
                    <Field text="Urgency">
                      <select value={panel.urgency} onChange={setP("urgency")} disabled={busy} style={input}>
                        {URGENCY.map(t => <option key={t.key} value={t.key}>{t.label}</option>)}
                      </select>
                    </Field>
                    <Field text="Size">
                      <select value={panel.size} onChange={setP("size")} disabled={busy} style={input}>
                        <option value="">Not sized</option>
                        {SIZES.map(t => <option key={t.key} value={t.key}>{t.label}</option>)}
                      </select>
                    </Field>
                    {(pages.length > 0 || panel.pageName) && (
                      <Field text="Page">
                        <select value={pageValue} onChange={pickPage} disabled={busy} style={input}>
                          <option value="">No specific page</option>
                          {pageValue === KEEP && <option value={KEEP}>{panel.pageName}</option>}
                          {pages.map(pg => <option key={pg.id} value={pg.id}>{pg.name}</option>)}
                        </select>
                      </Field>
                    )}
                  </div>
                  <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 14, minHeight: 32 }}>
                    <input type="checkbox" checked={keepPaste} onChange={e => setKeepPaste(e.target.checked)} disabled={busy} style={{ accentColor: B.accent, width: 16, height: 16 }} />
                    Save the pasted text as its first note
                    <select aria-label="Note source" value={note.source} onChange={setN("source")} disabled={busy || !keepPaste} style={{ ...input, width: "auto", minHeight: 32, padding: "2px 8px", fontSize: 13 }}>
                      {SOURCES.map(s => <option key={s.key} value={s.key}>{s.label}</option>)}
                    </select>
                  </label>
                </>
              )}

              {error && <div role="alert" style={{ fontSize: 14, color: B.redText }}>{error}</div>}
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button type="button" style={{ ...btnInk, opacity: busy || !canSave ? 0.6 : 1 }} disabled={busy || !canSave} onClick={save}>
                  {step === "saving" ? "Saving…" : kind === "note" ? "Save note" : "Add panel"}
                </button>
                <button type="button" style={btnLine} disabled={busy} onClick={() => { setStep("write"); setError(""); }}><ArrowLeft size={14} aria-hidden="true" />Back</button>
              </div>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
