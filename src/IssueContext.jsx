// src/IssueContext.jsx
// "Site details" for one issue (project): live and staging URLs, platform,
// the site's pages (name + path) and free-text notes. The AI reads these
// when it drafts panels from a letter. Clients only ever see the page
// names, in their "Which page?" picker; the rest stays in the dashboard.

import { useState } from "react";
import { doc, serverTimestamp, updateDoc } from "firebase/firestore";
import { Plus, X, Check } from "lucide-react";
import { db } from "./firebase";
import { B, FONT } from "./theme";
import { label, input, btnInk, btnLine } from "./ui";
import { PLATFORMS, newPageId } from "./catalog";

const MAX_PAGES = 50;
const small = { minHeight: 36, padding: "0 12px", fontSize: 12 };

// "example.com" → "https://example.com". "" stays "". Returns null when it
// can't be a web address.
function cleanUrl(raw) {
  const s = raw.trim();
  if (!s) return "";
  const withScheme = /^https?:\/\//i.test(s) ? s : `https://${s}`;
  try {
    const u = new URL(withScheme);
    if (!/^https?:$/.test(u.protocol) || !u.hostname.includes(".") || /\s/.test(withScheme)) return null;
    return withScheme.replace(/\/+$/, "").slice(0, 300);
  } catch { return null; }
}

// "about/" → "/about", "https://site.com/shop?x" → "/shop?x".
function cleanPath(raw) {
  let s = raw.trim();
  if (!s) return "/";
  if (/^https?:\/\//i.test(s)) {
    try { const u = new URL(s); s = u.pathname + u.search; } catch { /* keep as typed */ }
  }
  s = s.replace(/\s+/g, "-");
  if (!s.startsWith("/")) s = `/${s}`;
  return (s.length > 1 ? s.replace(/\/+$/, "") : s).slice(0, 200);
}

const fromProject = (p) => ({
  liveUrl:      p.liveUrl || "",
  stagingUrl:   p.stagingUrl || "",
  platform:     p.platform || "",
  pages:        (Array.isArray(p.pages) ? p.pages : []).map(pg => ({ id: pg.id || newPageId(), name: pg.name || "", path: pg.path || "" })),
  contextNotes: p.contextNotes || "",
});

// The parent remounts this per project (key), so it starts from saved values.
export default function IssueContext({ project, ink, onClose }) {
  const [form, setForm]     = useState(() => fromProject(project));
  const [saving, setSaving] = useState(false);
  const [error, setError]   = useState("");
  const [saved, setSaved]   = useState(false);

  const set = (k) => (e) => { setForm(f => ({ ...f, [k]: e.target.value })); setSaved(false); };
  const setPage = (id, k) => (e) => { setForm(f => ({ ...f, pages: f.pages.map(pg => pg.id === id ? { ...pg, [k]: e.target.value } : pg) })); setSaved(false); };
  const addPage = () => setForm(f => ({ ...f, pages: [...f.pages, { id: newPageId(), name: "", path: "" }] }));
  const removePage = (id) => { setForm(f => ({ ...f, pages: f.pages.filter(pg => pg.id !== id) })); setSaved(false); };

  const save = async (e) => {
    e.preventDefault();
    const liveUrl = cleanUrl(form.liveUrl);
    const stagingUrl = cleanUrl(form.stagingUrl);
    if (liveUrl === null)    { setError("The live URL doesn't look like a web address."); return; }
    if (stagingUrl === null) { setError("The staging URL doesn't look like a web address."); return; }
    const pages = form.pages
      .filter(pg => pg.name.trim() || pg.path.trim())
      .map(pg => ({ id: pg.id, name: (pg.name.trim() || cleanPath(pg.path)).slice(0, 80), path: cleanPath(pg.path) }));
    setError(""); setSaving(true);
    try {
      await updateDoc(doc(db, "projects", project.id), {
        liveUrl, stagingUrl,
        platform:     form.platform,
        pages,
        contextNotes: form.contextNotes.trim().slice(0, 4000),
        updatedAt:    serverTimestamp(),
      });
      setForm(f => ({ ...f, liveUrl, stagingUrl, pages, contextNotes: f.contextNotes.trim() }));
      setSaved(true);
    } catch (err) {
      console.error("Save site details failed:", err);
      setError("Couldn't save the site details. Try again.");
    } finally { setSaving(false); }
  };

  const field = { display: "flex", flexDirection: "column", gap: 6 };

  return (
    <form onSubmit={save} aria-label={`Site details for ${project.name}`}
      style={{ background: B.white, border: `2.5px solid ${B.text}`, borderTop: `8px solid ${ink.hex}`, padding: 20, display: "flex", flexDirection: "column", gap: 16, maxWidth: 760 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <span style={{ ...label, color: B.text }}>Issue #{project.issueNo} · Site details</span>
          <h3 style={{ margin: 0, fontFamily: FONT.display, fontWeight: 400, fontSize: 22 }}>{project.name}</h3>
          <span style={{ fontSize: 14, color: B.textSub, lineHeight: 1.45 }}>Only you see this. The AI reads it when drafting panels. The client's page shows only the page names, so they can pick one.</span>
        </div>
        <button type="button" onClick={onClose} aria-label="Close site details"
          style={{ minWidth: 40, minHeight: 40, border: `2px solid ${B.text}`, borderRadius: 3, background: B.white, cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center", color: B.text }}><X size={16} /></button>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12 }}>
        <label style={field}>
          <span style={label}>Live URL</span>
          <input style={input} value={form.liveUrl} onChange={set("liveUrl")} placeholder="https://riversidebakery.com" inputMode="url" autoComplete="off" />
        </label>
        <label style={field}>
          <span style={label}>Staging URL (optional)</span>
          <input style={input} value={form.stagingUrl} onChange={set("stagingUrl")} placeholder="https://staging.riversidebakery.com" inputMode="url" autoComplete="off" />
        </label>
        <label style={field}>
          <span style={label}>Platform</span>
          <select style={input} value={form.platform} onChange={set("platform")}>
            <option value="">Not set</option>
            {PLATFORMS.map(p => <option key={p.key} value={p.key}>{p.label}</option>)}
          </select>
        </label>
      </div>

      <fieldset style={{ border: 0, margin: 0, padding: 0, minWidth: 0, display: "flex", flexDirection: "column", gap: 8 }}>
        <legend style={{ ...label, marginBottom: 8 }}>Pages · {form.pages.length}</legend>
        {form.pages.length === 0 && <span style={{ fontSize: 14, color: B.textSub }}>No pages yet. Add the main ones (Home, About, Menu…) so clients can say which page they mean.</span>}
        {form.pages.map((pg, i) => (
          <div key={pg.id} style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr) 40px", gap: 8, alignItems: "center" }}>
            <input style={input} value={pg.name} onChange={setPage(pg.id, "name")} placeholder={i === 0 ? "Home" : "Page name"} aria-label={`Page ${i + 1} name`} maxLength={80} />
            <input style={{ ...input, fontFamily: FONT.lettering, fontSize: 16, letterSpacing: "0.02em" }} value={pg.path} onChange={setPage(pg.id, "path")} placeholder={i === 0 ? "/" : "/about"} aria-label={`Page ${i + 1} path`} maxLength={200} autoComplete="off" />
            <button type="button" onClick={() => removePage(pg.id)} aria-label={`Remove page ${pg.name || i + 1}`} title="Remove"
              style={{ minWidth: 40, minHeight: 40, border: 0, background: "none", cursor: "pointer", color: B.textSub, display: "inline-flex", alignItems: "center", justifyContent: "center" }}><X size={16} /></button>
          </div>
        ))}
        {form.pages.length < MAX_PAGES && (
          <div><button type="button" style={{ ...btnLine, ...small }} onClick={addPage}><Plus size={14} />Add page</button></div>
        )}
      </fieldset>

      <label style={field}>
        <span style={label}>Notes for the AI and you</span>
        <textarea style={{ ...input, resize: "vertical", lineHeight: 1.5 }} rows={4} maxLength={4000} value={form.contextNotes} onChange={set("contextNotes")}
          placeholder="Theme, plugins, where things live, who to ask about what. E.g. Menu prices come from Square; hero images are in Media > Homepage." />
      </label>

      {error && <div role="alert" style={{ color: B.redText, fontSize: 14 }}>{error}</div>}
      <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
        <button type="submit" style={btnInk} disabled={saving}>{saving ? "Saving…" : "Save site details"}</button>
        {saved && <span role="status" style={{ ...label, color: B.accent, display: "inline-flex", alignItems: "center", gap: 4 }}><Check size={13} />Saved</span>}
      </div>
    </form>
  );
}
