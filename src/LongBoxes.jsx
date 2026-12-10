// src/LongBoxes.jsx
// Clients ("long boxes") and their projects ("issues").
// Each client has a private link (/c/<token>) that will open their report
// page and update form. Owner-only: Firestore rules block everyone else.

import { useEffect, useState } from "react";
import {
  collection, addDoc, updateDoc, doc, onSnapshot, query, orderBy, serverTimestamp,
} from "firebase/firestore";
import { ChevronLeft, Copy, Check, RefreshCw, Plus } from "lucide-react";
import { db } from "./firebase";
import { B, FONT, PhaselineLogo } from "./theme";
import { STAGES, stageIndex, COVER_INKS, inkFor, newLinkToken, clientLinkURL } from "./catalog";

const label = { fontFamily: FONT.lettering, fontWeight: 700, fontSize: 12, letterSpacing: "0.08em", textTransform: "uppercase", color: B.textSub };
const h2 = { margin: 0, fontFamily: FONT.display, fontWeight: 400, fontSize: 26, color: B.text };
const input = { width: "100%", minHeight: 44, padding: "10px 12px", border: `1.5px solid ${B.border}`, borderRadius: 4, fontSize: 15, fontFamily: FONT.body, color: B.text, background: B.white, boxSizing: "border-box" };
const btnInk = { minHeight: 44, padding: "0 16px", border: `2px solid ${B.text}`, borderRadius: 3, background: B.text, color: B.white, fontFamily: FONT.body, fontWeight: 700, fontSize: 13, letterSpacing: "0.04em", textTransform: "uppercase", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 6 };
const btnLine = { ...btnInk, background: "transparent", color: B.text, border: `2px solid ${B.border}` };

// ── Data ──────────────────────────────────────────────────────
// Run a Firestore write; on failure, log it and tell the owner.
async function tryWrite(what, fn) {
  try {
    await fn();
  } catch (e) {
    console.error(`${what} failed:`, e);
    window.alert(`Couldn't ${what}. Try again.`);
  }
}

function useCollection(name) {
  const [rows, setRows] = useState(null);
  useEffect(() => {
    const q = query(collection(db, name), orderBy("createdAt", "asc"));
    return onSnapshot(q,
      snap => setRows(snap.docs.map(d => ({ id: d.id, ...d.data() }))),
      err  => { console.error(`${name} listener error:`, err); setRows([]); });
  }, [name]);
  return rows;
}

// ── New client form ───────────────────────────────────────────
function NewClientForm({ usedInks, onCreated, onCancel }) {
  const firstFree = COVER_INKS.find(i => !usedInks.includes(i.key))?.key || COVER_INKS[0].key;
  const [name, setName]       = useState("");
  const [contact, setContact] = useState("");
  const [color, setColor]     = useState(firstFree);
  const [saving, setSaving]   = useState(false);
  const [err, setErr]         = useState("");

  const save = async (e) => {
    e.preventDefault();
    if (!name.trim()) { setErr("Give the client a name."); return; }
    setSaving(true); setErr("");
    try {
      const ref = await addDoc(collection(db, "clients"), {
        name: name.trim().slice(0, 120),
        contactName: contact.trim().slice(0, 120),
        color,
        linkToken: newLinkToken(),
        active: true,
        notes: "",
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      onCreated(ref.id);
    } catch (e2) {
      console.error("Create client failed:", e2);
      setErr("Couldn't save the client. Try again.");
      setSaving(false);
    }
  };

  return (
    <form onSubmit={save} style={{ background: B.white, border: `2.5px solid ${B.text}`, padding: 20, display: "flex", flexDirection: "column", gap: 14 }}>
      <h3 style={{ ...h2, fontSize: 20 }}>New long box</h3>
      <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <span style={label}>Client name</span>
        <input style={input} value={name} onChange={e => setName(e.target.value)} placeholder="Riverside Bakery" autoFocus />
      </label>
      <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <span style={label}>Contact (optional)</span>
        <input style={input} value={contact} onChange={e => setContact(e.target.value)} placeholder="Dana" />
      </label>
      <fieldset style={{ border: 0, padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 8 }}>
        <legend style={{ ...label, marginBottom: 8 }}>Cover ink</legend>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {COVER_INKS.map(ink => (
            <button key={ink.key} type="button" onClick={() => setColor(ink.key)} aria-pressed={color === ink.key} aria-label={ink.name}
              style={{ width: 44, height: 44, background: ink.hex, border: `3px solid ${color === ink.key ? B.text : "transparent"}`, outline: `1px solid ${B.border}`, cursor: "pointer", padding: 0 }} />
          ))}
        </div>
      </fieldset>
      {err && <div role="alert" style={{ color: B.redText, fontSize: 14 }}>{err}</div>}
      <div style={{ display: "flex", gap: 8 }}>
        <button type="submit" style={btnInk} disabled={saving}>{saving ? "Saving…" : "Create client"}</button>
        <button type="button" style={btnLine} onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}

// ── Client link row ───────────────────────────────────────────
function ClientLink({ client }) {
  const [copied, setCopied] = useState(false);
  const url = clientLinkURL(client.linkToken);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch (e) {
      console.error("Copy failed:", e);
    }
  };

  const regenerate = async () => {
    if (!window.confirm(`Make a new link for ${client.name}? The old link will stop working.`)) return;
    await tryWrite("make a new link", () =>
      updateDoc(doc(db, "clients", client.id), { linkToken: newLinkToken(), updatedAt: serverTimestamp() }));
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <span style={label}>Private client link · report page + update form</span>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <input readOnly value={url} aria-label="Client link" style={{ ...input, flex: "1 1 280px", fontFamily: FONT.lettering, fontSize: 15, letterSpacing: "0.02em", background: B.newsprint }} onFocus={e => e.target.select()} />
        <button type="button" style={btnInk} onClick={copy}>{copied ? <Check size={15} /> : <Copy size={15} />}{copied ? "Copied" : "Copy"}</button>
        <button type="button" style={btnLine} onClick={regenerate}><RefreshCw size={15} />New link</button>
      </div>
    </div>
  );
}

// ── Issue cover (one project) ─────────────────────────────────
function IssueCover({ project, ink }) {
  const current = stageIndex(project.stage);
  const setStage = (key) => tryWrite("change the stage", () =>
    updateDoc(doc(db, "projects", project.id), { stage: key, updatedAt: serverTimestamp() }));

  return (
    <article style={{ flex: "0 1 240px", minWidth: 200, display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={{ aspectRatio: "2 / 3", border: `3px solid ${B.text}`, background: ink.light, display: "flex", flexDirection: "column", boxShadow: "6px 6px 0 rgba(0,0,0,0.16)" }}>
        <div style={{ background: ink.hex, borderBottom: `3px solid ${B.text}`, padding: "8px 10px", display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 6 }}>
          <span style={{ fontFamily: FONT.display, fontSize: 20, lineHeight: 1, color: ink.onHex }}>{project.name}</span>
          <span style={{ background: B.white, border: `2px solid ${B.text}`, padding: "1px 6px", fontFamily: FONT.display, fontSize: 13 }}>#{project.issueNo}</span>
        </div>
        <div className="pl-halftone" style={{ flex: 1, margin: 12, border: `2px solid ${B.text}`, backgroundColor: ink.hex, opacity: 0.8 }} aria-hidden="true" />
        {project.tagline && (
          <div style={{ margin: "0 12px 12px", background: B.white, border: `2px solid ${B.text}`, padding: "6px 8px", fontFamily: FONT.lettering, fontWeight: 700, textTransform: "uppercase", fontSize: 14 }}>{project.tagline}</div>
        )}
      </div>
      <div role="group" aria-label={`${project.name} stage`} style={{ display: "grid", gridTemplateColumns: "repeat(6, minmax(0, 1fr))", gap: 3 }}>
        {STAGES.map((s, k) => (
          <button key={s.key} type="button" onClick={() => setStage(s.key)} title={`${s.label}: ${s.hint}`} aria-pressed={k === current}
            style={{ padding: 0, border: 0, background: "none", cursor: "pointer", display: "flex", flexDirection: "column", gap: 3, minHeight: 32 }}>
            <span style={{ height: 8, width: "100%", background: k <= current ? ink.hex : B.border, outline: k === current ? `2px solid ${B.text}` : "none" }} />
            <span style={{ fontFamily: FONT.lettering, fontWeight: 700, fontSize: 10, textTransform: "uppercase", color: k === current ? B.text : B.muted, lineHeight: 1.1, textAlign: "left" }}>{s.label}</span>
          </button>
        ))}
      </div>
    </article>
  );
}

// ── New issue form ────────────────────────────────────────────
function NewIssueForm({ client, nextNo }) {
  const [open, setOpen]       = useState(false);
  const [name, setName]       = useState("");
  const [tagline, setTagline] = useState("");
  const [saving, setSaving]   = useState(false);

  const save = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      await addDoc(collection(db, "projects"), {
        clientId: client.id,
        name: name.trim().slice(0, 80),
        tagline: tagline.trim().slice(0, 80),
        issueNo: nextNo,
        stage: "script",
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setName(""); setTagline(""); setOpen(false);
    } catch (e2) {
      console.error("Create project failed:", e2);
    } finally {
      setSaving(false);
    }
  };

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)}
        style={{ flex: "0 1 240px", minWidth: 200, aspectRatio: "2 / 3", border: `2.5px dashed ${B.muted}`, background: "transparent", cursor: "pointer", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 8, color: B.textSub, fontFamily: FONT.display, fontSize: 18 }}>
        <Plus size={28} />New issue #{nextNo}
      </button>
    );
  }
  return (
    <form onSubmit={save} style={{ flex: "0 1 260px", minWidth: 220, border: `2.5px solid ${B.text}`, background: B.white, padding: 16, display: "flex", flexDirection: "column", gap: 12, alignSelf: "flex-start" }}>
      <span style={{ ...h2, fontSize: 18 }}>Issue #{nextNo}</span>
      <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <span style={label}>Project name</span>
        <input style={input} value={name} onChange={e => setName(e.target.value)} placeholder="Website refresh" autoFocus />
      </label>
      <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <span style={label}>Cover tagline (optional)</span>
        <input style={input} value={tagline} onChange={e => setTagline(e.target.value)} placeholder="The croissant returns!" />
      </label>
      <div style={{ display: "flex", gap: 8 }}>
        <button type="submit" style={btnInk} disabled={saving}>{saving ? "Saving…" : "Create"}</button>
        <button type="button" style={btnLine} onClick={() => setOpen(false)}>Cancel</button>
      </div>
    </form>
  );
}

// ── Main view ─────────────────────────────────────────────────
export default function LongBoxes({ onBack }) {
  const clients  = useCollection("clients");
  const projects = useCollection("projects");
  const [selectedId, setSelectedId] = useState(null);
  const [adding, setAdding]         = useState(false);

  const loading  = clients === null || projects === null;
  const list     = clients || [];
  const selected = list.find(c => c.id === selectedId) || list[0] || null;
  const mine     = (projects || []).filter(p => p.clientId === selected?.id).sort((a, b) => (a.issueNo || 0) - (b.issueNo || 0));
  const nextNo   = mine.reduce((n, p) => Math.max(n, p.issueNo || 0), 0) + 1;
  const countFor = (id) => (projects || []).filter(p => p.clientId === id).length;

  const toggleActive = () => tryWrite(selected.active === false ? "unarchive the client" : "archive the client", () =>
    updateDoc(doc(db, "clients", selected.id), { active: selected.active === false, updatedAt: serverTimestamp() }));

  return (
    <div style={{ minHeight: "100vh", background: B.offWhite, color: B.text, fontFamily: FONT.body }}>
      <header style={{ background: B.text, padding: "0 16px" }}>
        <div style={{ maxWidth: 1280, margin: "0 auto", height: 56, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <button type="button" onClick={onBack} aria-label="Back to tickets" style={{ background: "none", border: 0, color: B.white, cursor: "pointer", minHeight: 44, display: "flex", alignItems: "center" }}><ChevronLeft size={22} /></button>
            <PhaselineLogo dark size="sm" />
          </div>
          <span style={{ ...label, color: "rgba(255,255,255,0.7)" }}>Clients and projects</span>
        </div>
      </header>

      <main style={{ maxWidth: 1280, margin: "0 auto", padding: "28px 20px 64px", display: "flex", flexDirection: "column", gap: 28 }}>
        <section style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 12, flexWrap: "wrap", borderBottom: `3px solid ${B.text}`, paddingBottom: 10 }}>
            <h1 style={{ ...h2, fontSize: 34 }}>The long boxes</h1>
            {!adding && <button type="button" style={btnInk} onClick={() => setAdding(true)}><Plus size={15} />New client</button>}
          </div>

          {adding && (
            <NewClientForm usedInks={list.map(c => c.color)}
              onCreated={(id) => { setAdding(false); setSelectedId(id); }}
              onCancel={() => setAdding(false)} />
          )}

          {loading && <div style={label}>Opening the boxes…</div>}
          {!loading && list.length === 0 && !adding && (
            <div style={{ border: `2px dashed ${B.border}`, padding: 28, textAlign: "center", color: B.textSub }}>
              No long boxes yet. Add your first client to start the collection.
            </div>
          )}

          <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
            {list.map(c => {
              const ink = inkFor(c.color);
              const isSel = selected?.id === c.id;
              const n = countFor(c.id);
              return (
                <button key={c.id} type="button" onClick={() => setSelectedId(c.id)} aria-pressed={isSel}
                  style={{ flex: "1 1 220px", textAlign: "left", minHeight: 68, padding: "12px 14px", background: B.white, color: B.text, cursor: "pointer", fontFamily: FONT.body,
                    border: `1px solid ${isSel ? B.text : B.border}`, borderTop: `6px solid ${ink.hex}`, boxShadow: isSel ? `4px 4px 0 ${B.text}` : "none", opacity: c.active === false ? 0.55 : 1 }}>
                  <span style={{ display: "block", fontWeight: 800, fontSize: 16 }}>{c.name}</span>
                  <span style={label}>{n} {n === 1 ? "issue" : "issues"}{c.contactName ? ` · ${c.contactName}` : ""}{c.active === false ? " · archived" : ""}</span>
                </button>
              );
            })}
          </div>
        </section>

        {selected && (
          <section style={{ display: "flex", flexDirection: "column", gap: 18, borderTop: `3px solid ${B.text}`, paddingTop: 18 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12, flexWrap: "wrap" }}>
              <h2 style={h2}>{selected.name}</h2>
              <button type="button" style={btnLine} onClick={toggleActive}>{selected.active === false ? "Unarchive" : "Archive client"}</button>
            </div>
            <ClientLink client={selected} />
            <div style={{ display: "flex", flexWrap: "wrap", gap: 24, alignItems: "flex-start" }}>
              {mine.map(p => <IssueCover key={p.id} project={p} ink={inkFor(selected.color)} />)}
              <NewIssueForm key={selected.id} client={selected} nextNo={nextNo} />
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
