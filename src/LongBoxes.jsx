// src/LongBoxes.jsx
// One client's long box at a time. A sticky header says whose box this is
// (big name, tinted with the client's cover ink) and holds the client
// switcher, Share link and the tabs:
//
//   Panels   tasks as a board by status, filtered by issue   (default)
//   Issues   projects as covers with their production stage, and each
//            issue's site details (URLs, platform, pages, notes) and
//            wrap-up (hours and what shipped, to copy)
//   Letters  client updates; handled ones fold into Earlier mail
//   Files    what the client attached to their letters, by issue
//   Settings name, contact, cover ink, private link, archive
//
// The open client, tab, issue filter and panel live in the URL (see
// route.js), and every tab reads only that client's rows. The Panels tab
// opens with "Previously on…", a short saved AI recap of the last 30 days,
// and "This week", the update the owner publishes to the client's page.
// Home ("/") is the pull list (PullList.jsx), not a box.

import { useEffect, useState } from "react";
import {
  collection, addDoc, updateDoc, doc, serverTimestamp,
} from "firebase/firestore";
import { Plus, Globe, History, PackageCheck } from "lucide-react";
import { db } from "./firebase";
import { B, FONT } from "./theme";
import { label, h2, input, btnInk, btnLine } from "./ui";
import { STAGES, stageIndex, COVER_INKS, inkFor, newLinkToken } from "./catalog";
import { usePanels } from "./data";
import PanelList from "./PanelList";
import PanelDrawer from "./PanelDrawer";
import ClientLetters from "./ClientLetters";
import ClientSettings from "./ClientSettings";
import ClientFiles from "./ClientFiles";
import IssueContext from "./IssueContext";
import ClientSwitcher from "./ClientSwitcher";
import ShareLink from "./ShareLink";
import SectionHead from "./SectionHead";
import Summary from "./Summary";
import WeeklyUpdate from "./WeeklyUpdate";
import WrapUp from "./WrapUp";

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

// ── New client form ───────────────────────────────────────────
export function NewClientForm({ usedInks, onCreated, onCancel }) {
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

// ── Issue cover (one project) ─────────────────────────────────
function IssueCover({ project, ink, openCount, doneCount, onView, onSite, siteOpen, onWrap, wrapOpen }) {
  const current = stageIndex(project.stage);
  const setStage = (key) => tryWrite("change the stage", () =>
    updateDoc(doc(db, "projects", project.id), { stage: key, updatedAt: serverTimestamp() }));

  return (
    <article style={{ flex: "0 1 220px", minWidth: 180, display: "flex", flexDirection: "column", gap: 10 }}>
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
      <button type="button" onClick={onView} style={{ ...btnLine, minHeight: 36, fontSize: 12, justifyContent: "space-between" }}>
        {openCount} open {openCount === 1 ? "panel" : "panels"}<span aria-hidden="true">→</span>
      </button>
      <button type="button" onClick={onSite} aria-expanded={siteOpen}
        style={{ ...btnLine, minHeight: 36, fontSize: 12, justifyContent: "space-between", borderColor: siteOpen ? B.text : B.border, background: siteOpen ? B.newsprint : "transparent" }}>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}><Globe size={13} aria-hidden="true" />Site details</span>
        <span style={{ fontFamily: FONT.lettering, fontWeight: 700, color: B.textSub }}>{siteSummary(project)}</span>
      </button>
      <button type="button" onClick={onWrap} aria-expanded={wrapOpen}
        style={{ ...btnLine, minHeight: 36, fontSize: 12, justifyContent: "space-between", borderColor: wrapOpen ? B.text : B.border, background: wrapOpen ? B.newsprint : "transparent" }}>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}><PackageCheck size={13} aria-hidden="true" />Wrap-up</span>
        <span style={{ fontFamily: FONT.lettering, fontWeight: 700, color: B.textSub }}>{doneCount} shipped</span>
      </button>
    </article>
  );
}

// "5 pages", "Set", or "Not set" for the Site details button.
function siteSummary(p) {
  const pages = Array.isArray(p.pages) ? p.pages.length : 0;
  if (pages) return `${pages} ${pages === 1 ? "page" : "pages"}`;
  return p.liveUrl || p.platform || p.contextNotes ? "Set" : "Not set";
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
        style={{ flex: "0 1 220px", minWidth: 180, aspectRatio: "2 / 3", border: `2.5px dashed ${B.muted}`, background: "transparent", cursor: "pointer", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 8, color: B.textSub, fontFamily: FONT.display, fontSize: 18 }}>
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

// ── Sticky client header ──────────────────────────────────────
function ClientHeader({ client, ink, tabs, tab, onTab, switcher }) {
  const archived = client.active === false;
  return (
    <div style={{ position: "sticky", top: 0, zIndex: 20, margin: "0 calc(-1 * var(--pl-gutter))", background: ink.light, borderTop: `8px solid ${ink.hex}`, borderBottom: `3px solid ${B.text}` }}>
      <div style={{ padding: "14px var(--pl-gutter) 0", display: "flex", flexDirection: "column", gap: 12 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          {/* A tiny spine in the client's ink, like the label end of a long box. */}
          <span aria-hidden="true" style={{ width: 18, alignSelf: "stretch", minHeight: 44, background: ink.hex, border: `2.5px solid ${B.text}`, boxShadow: `3px 3px 0 ${B.text}` }} />
          <div style={{ flex: "1 1 240px", minWidth: 0, display: "flex", flexDirection: "column", gap: 2 }}>
            <span style={{ ...label, color: B.text }}>Long box · Client{client.contactName ? ` · ${client.contactName}` : ""}</span>
            <h1 style={{ margin: 0, fontFamily: FONT.display, fontWeight: 400, fontSize: "clamp(28px, 5vw, 44px)", lineHeight: 1, color: B.text, overflowWrap: "anywhere" }}>
              {client.name}
              {archived && <span style={{ ...label, marginLeft: 10, verticalAlign: "middle", background: B.white, border: `1.5px solid ${B.text}`, padding: "2px 6px", color: B.text }}>Archived</span>}
            </h1>
          </div>
          <div style={{ display: "flex", gap: 8, alignItems: "center", marginLeft: "auto" }}>
            {switcher}
            <ShareLink client={client} />
          </div>
        </div>

        <nav aria-label={`${client.name} sections`} style={{ display: "flex", gap: 4, overflowX: "auto", marginBottom: -3 }}>
          {tabs.map(t => {
            const on = t.key === tab;
            return (
              <a key={t.key} href={t.href} className="pl-tab" aria-current={on ? "page" : undefined}
                onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return; e.preventDefault(); onTab(t.key); }}
                style={{ display: "inline-flex", alignItems: "center", gap: 6, minHeight: 44, padding: "0 14px", textDecoration: "none", whiteSpace: "nowrap",
                  fontFamily: FONT.lettering, fontWeight: 700, fontSize: 15, letterSpacing: "0.08em", textTransform: "uppercase",
                  color: on ? B.text : B.textSub, background: on ? B.offWhite : "transparent",
                  border: `3px solid ${on ? B.text : "transparent"}`, borderBottom: `3px solid ${on ? B.offWhite : "transparent"}` }}>
                {t.label}
                {t.badge != null && (
                  <span style={{ minWidth: 20, height: 20, padding: "0 6px", borderRadius: 10, display: "inline-flex", alignItems: "center", justifyContent: "center",
                    background: t.hot ? B.accent : "rgba(21,19,15,0.08)", color: t.hot ? B.white : B.text, fontFamily: FONT.body, fontSize: 11, fontWeight: 800, letterSpacing: 0 }}>{t.badge}</span>
                )}
              </a>
            );
          })}
        </nav>
      </div>
    </div>
  );
}

// ── Main view ─────────────────────────────────────────────────
// clients, projects, letters: live rows from the Dashboard (null while loading).
// unreadByClient: { clientId: count } of new letters, shared with the mail tray.
// route/go: the URL state (route.js). onSelect(id): switch client.
// onOpenLetter(clientId, letterId): open a letter in its client's Letters tab.
// focus: { id, n }, the letter to scroll to.
export default function LongBoxes({ clients, projects, letters, unreadByClient, boxesError, lettersError, route, go, onSelect, onOpenLetter, focus }) {
  const [adding, setAdding] = useState(false);
  // The issue whose site details are open on the Issues tab.
  const [siteId, setSiteId] = useState(null);
  const [wrapId, setWrapId] = useState(null);

  const loading  = clients === null || projects === null || letters === null;
  const list     = clients || [];
  const selected = loading ? null : list.find(c => c.id === route.clientId) || null;
  const clientId = selected?.id ?? null;

  // Everything below is scoped to the open client only.
  const { rows: panels, error: panelsError } = usePanels(clientId);
  const mine      = (projects || []).filter(p => p.clientId === clientId).sort((a, b) => (a.issueNo || 0) - (b.issueNo || 0));
  const nextNo    = mine.reduce((n, p) => Math.max(n, p.issueNo || 0), 0) + 1;
  const myLetters = (letters || []).filter(l => l.clientId === clientId);
  const ink       = inkFor(selected?.color);
  const countFor  = (id) => (projects || []).filter(p => p.clientId === id).length;
  // A panel in the URL opens only if it's this client's.
  const openPanel = route.panel && panels ? panels.find(p => p.id === route.panel) || null : null;
  // Only this client's issue can be open, so switching boxes closes it.
  const siteProject = mine.find(p => p.id === siteId) || null;
  const wrapProject = mine.find(p => p.id === wrapId) || null;

  // The browser tab says whose box this is too.
  useEffect(() => {
    document.title = selected ? `${selected.name} · Phaseline` : "Phaseline";
  }, [selected]);

  const switcher = (
    <ClientSwitcher clients={list} currentId={clientId} unreadByClient={unreadByClient} projectCount={countFor}
      onSelect={(id) => { setAdding(false); onSelect(id); }} onNew={() => setAdding(true)} />
  );

  const newClientForm = adding && (
    <NewClientForm usedInks={list.map(c => c.color)}
      onCreated={(id) => { setAdding(false); onSelect(id); }}
      onCancel={() => setAdding(false)} />
  );

  if (loading) return <div style={{ ...label, paddingTop: 28 }}>Opening the boxes…</div>;

  if (boxesError) return (
    <div role="alert" style={{ marginTop: 28, border: `2px solid ${B.red}`, padding: 18, color: B.redText, fontSize: 14 }}>
      Couldn't load your long boxes. Refresh the page to try again.
    </div>
  );

  // No clients yet, or the URL names a box that isn't here.
  if (!selected) return (
    <div style={{ paddingTop: 28, display: "flex", flexDirection: "column", gap: 16 }}>
      <SectionHead as="h1" title="Long boxes" plain="Clients" size={34} rule>
        {list.length > 0 && switcher}
        {!adding && <button type="button" style={btnInk} onClick={() => setAdding(true)}><Plus size={15} />New client</button>}
      </SectionHead>
      {newClientForm}
      {!adding && (list.length === 0 ? (
        <div style={{ border: `2px dashed ${B.border}`, padding: 28, textAlign: "center", color: B.textSub, display: "flex", flexDirection: "column", gap: 12, alignItems: "center" }}>
          No long boxes yet. Each client gets a box for their projects, updates and tasks.
          <button type="button" style={btnInk} onClick={() => setAdding(true)}><Plus size={15} />Add your first client</button>
        </div>
      ) : route.clientId ? (
        <div style={{ border: `2px dashed ${B.border}`, padding: 22, color: B.textSub, fontSize: 14 }}>
          That long box isn't here. It may have been removed, or the link is wrong. Pick a client with Switch box.
        </div>
      ) : null)}
    </div>
  );

  const openCount = (panels || []).filter(p => p.status !== "done").length;
  const newCount  = unreadByClient[clientId] || 0;
  const fileCount = myLetters.reduce((n, l) => n + (Array.isArray(l.attachments) ? l.attachments.length : 0), 0);
  const tabs = [
    { key: "panels",   label: "Panels",   badge: panels ? openCount : null },
    { key: "issues",   label: "Issues",   badge: mine.length },
    { key: "letters",  label: "Letters",  badge: newCount || null, hot: newCount > 0 },
    { key: "files",    label: "Files",    badge: fileCount || null },
    { key: "settings", label: "Settings", badge: null },
  ].map(t => ({ ...t, href: `/box/${encodeURIComponent(clientId)}/${t.key}` }));

  const setTab = (key) => go({ tab: key, panel: null });
  const viewIssue = (id) => go({ tab: "panels", issue: id, panel: null });

  return (
    <div style={{ color: B.text, fontFamily: FONT.body }}>
      <ClientHeader client={selected} ink={ink} tabs={tabs} tab={route.tab} onTab={setTab} switcher={switcher} />

      <div style={{ paddingTop: 24, display: "flex", flexDirection: "column", gap: 24 }}>
        {newClientForm}

        {route.tab === "panels" && (
          <Summary key={`recap-${clientId}`} summaryId={`client-${clientId}`} action="recap" clientId={clientId} heading="Previously on…" icon={History}
            emptyText="No recap yet."
            changedSince={(at) => myLetters.some(l => (l.createdAt?.toMillis?.() ?? 0) > at)
              || (panels || []).some(p => (p.updatedAt?.toMillis?.() ?? 0) > at || (p.createdAt?.toMillis?.() ?? 0) > at)} />
        )}

        {route.tab === "panels" && <WeeklyUpdate key={`week-${clientId}`} client={selected} />}

        {route.tab === "panels" && (
          <PanelList key={clientId} client={selected} ink={ink} projects={mine} panels={panels} error={panelsError}
            issue={route.issue} onIssue={(id) => go({ issue: id })} onOpenPanel={(id) => go({ panel: id })} />
        )}

        {route.tab === "issues" && (
          <section style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <SectionHead title="Issues" plain="Projects" />
            <div style={{ display: "flex", flexWrap: "wrap", gap: 24, alignItems: "flex-start" }}>
              {mine.map(p => (
                <IssueCover key={p.id} project={p} ink={ink} onView={() => viewIssue(p.id)}
                  siteOpen={siteProject?.id === p.id} onSite={() => setSiteId(id => id === p.id ? null : p.id)}
                  wrapOpen={wrapProject?.id === p.id} onWrap={() => setWrapId(id => id === p.id ? null : p.id)}
                  doneCount={(panels || []).filter(x => x.projectId === p.id && x.status === "done").length}
                  openCount={(panels || []).filter(x => x.projectId === p.id && x.status !== "done").length} />
              ))}
              <NewIssueForm key={clientId} client={selected} nextNo={nextNo} />
            </div>
            {mine.length === 0 && <div style={{ fontSize: 14, color: B.textSub }}>No issues yet. Start one for each project you're doing for {selected.name}.</div>}
            {siteProject && <IssueContext key={siteProject.id} project={siteProject} ink={ink} onClose={() => setSiteId(null)} />}
            {wrapProject && <WrapUp key={wrapProject.id} project={wrapProject} ink={ink} panels={(panels || []).filter(x => x.projectId === wrapProject.id)} onClose={() => setWrapId(null)} />}
          </section>
        )}

        {route.tab === "letters" && (
          <ClientLetters key={clientId} client={selected} ink={ink}
            letters={myLetters} error={lettersError} projects={mine} panels={panels} focusId={focus.id} focusN={focus.n}
            onOpenPanel={(id) => go({ tab: "panels", panel: id })} />
        )}

        {route.tab === "files" && (
          <ClientFiles key={clientId} client={selected} ink={ink} letters={myLetters} projects={mine} error={lettersError}
            onOpenLetter={(letterId) => onOpenLetter(clientId, letterId)} />
        )}

        {route.tab === "settings" && <ClientSettings key={clientId} client={selected} />}
      </div>

      {openPanel && (
        <PanelDrawer key={openPanel.id} panel={openPanel} client={selected} ink={ink} projects={mine} letters={myLetters}
          onClose={() => go({ panel: null })}
          onOpenLetter={(letterId) => onOpenLetter(clientId, letterId)} />
      )}
    </div>
  );
}
